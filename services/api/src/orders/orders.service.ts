import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { PricingEngineService } from '../pricing/pricing-engine.service';
import { PricingService } from '../pricing/pricing.service';
import { ServiceCoverageService } from '../service-coverage/service-coverage.service';
import type { CancelOrderDto, OrderDraftDto, OrderListQueryDto } from './order.dto';
import { OrderStateService } from './order-state.service';
import { ROUTE_METRICS_PROVIDER, type RouteMetricsProvider } from './route-metrics.provider';

const orderInclude = {
  stops: {
    include: { items: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
    orderBy: { sequence: 'asc' },
  },
  quotes: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
  statusHistory: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  assignments: {
    orderBy: { assignedAt: 'desc' },
    take: 1,
    select: {
      status: true,
      assignedAt: true,
      releasedAt: true,
    },
  },
} satisfies Prisma.OrderInclude;

type LoadedOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export interface OrderPage {
  data: OrderResponse[];
  nextCursor: string | null;
}

export interface OrderResponse {
  id: string;
  status: string;
  paymentStatus: string;
  currency: string;
  deliveryAddress: { formattedAddress: string; latitude: number; longitude: number };
  quotedTotal: number | null;
  finalTotal: number | null;
  cancellationReason: string | null;
  confirmedAt: Date | null;
  executionStartedAt: Date | null;
  completedAt: Date | null;
  deliveredAt: Date | null;
  progress:
    | 'WAITING_FOR_PAYMENT'
    | 'SEARCHING_FOR_RUNNER'
    | 'RUNNER_ASSIGNED'
    | 'IN_PROGRESS'
    | 'COMPLETED'
    | 'CANCELLED';
  nextDisplayState: string;
  assignment: {
    status: string;
    assignedAt: Date;
    releasedAt: Date | null;
  } | null;
  createdAt: Date;
  updatedAt: Date;
  stops: Array<{
    id: string;
    sequence: number;
    taskType: string;
    title: string;
    formattedAddress: string;
    latitude: number;
    longitude: number;
    customerInstructions: string | null;
    estimatedPurchaseAmount: number | null;
    status: string;
    arrivedAt: Date | null;
    completedAt: Date | null;
    items: Array<{
      id: string;
      name: string;
      quantity: number;
      notes: string | null;
      substitutionPolicy: string;
      estimatedAmount: number | null;
      status: string;
    }>;
  }>;
  statusHistory: Array<{
    previousStatus: string | null;
    newStatus: string;
    reason: string | null;
    createdAt: Date;
  }>;
}

@Injectable()
export class OrdersService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly coverage: ServiceCoverageService,
    private readonly states: OrderStateService,
    private readonly pricing: PricingService,
    private readonly engine: PricingEngineService,
    @Inject(ROUTE_METRICS_PROVIDER) private readonly metrics: RouteMetricsProvider,
  ) {}

  public async create(userId: string, body: OrderDraftDto): Promise<OrderResponse> {
    this.assertStops(body);
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.customerProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (!profile)
        throw new BadRequestException('Create a customer profile before creating an order');
      const destination = await this.resolveDestination(tx, profile.id, body);
      await this.validateCoverage(destination.latitude, destination.longitude, body, tx);
      const order = await tx.order.create({
        data: {
          customerUserId: userId,
          customerId: profile.id,
          savedDeliveryAddressId: destination.addressId,
          deliveryFormattedAddress: destination.formattedAddress,
          deliveryLatitude: destination.latitude,
          deliveryLongitude: destination.longitude,
          currency: 'EGP',
          stops: { create: this.stopCreates(body) },
          statusHistory: {
            create: { previousStatus: null, newStatus: 'DRAFT', actorUserId: userId },
          },
        },
        include: orderInclude,
      });
      return this.toResponse(order);
    });
  }

  public async list(userId: string, query: OrderListQueryDto): Promise<OrderPage> {
    const rows = await this.prisma.order.findMany({
      where: { customerUserId: userId, ...(query.status ? { status: query.status } : {}) },
      include: orderInclude,
      orderBy: { id: 'desc' },
      take: 21,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > 20;
    const data = rows.slice(0, 20);
    return {
      data: data.map((order) => this.toResponse(order)),
      nextCursor: hasMore ? (data.at(-1)?.id ?? null) : null,
    };
  }

  public async get(userId: string, orderId: string): Promise<OrderResponse> {
    return this.toResponse(await this.owned(userId, orderId));
  }

  public async update(
    userId: string,
    orderId: string,
    body: OrderDraftDto,
  ): Promise<OrderResponse> {
    this.assertStops(body);
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.order.findFirst({
        where: { id: orderId, customerUserId: userId },
        select: { id: true, status: true, customerId: true },
      });
      if (!current) throw new NotFoundException('Order not found');
      if (current.status !== 'DRAFT')
        throw new ConflictException('Only draft orders may be edited');
      const destination = await this.resolveDestination(tx, current.customerId, body);
      await this.validateCoverage(destination.latitude, destination.longitude, body, tx);
      await tx.orderStop.deleteMany({ where: { orderId } });
      const order = await tx.order.update({
        where: { id: orderId },
        data: {
          savedDeliveryAddressId: destination.addressId,
          deliveryFormattedAddress: destination.formattedAddress,
          deliveryLatitude: destination.latitude,
          deliveryLongitude: destination.longitude,
          stops: { create: this.stopCreates(body) },
        },
        include: orderInclude,
      });
      return this.toResponse(order);
    });
  }

  public async cancel(
    userId: string,
    orderId: string,
    body: CancelOrderDto,
  ): Promise<OrderResponse> {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, customerUserId: userId } });
      if (!order) throw new NotFoundException('Order not found');
      const paymentIntentCount =
        order.status === 'AWAITING_PAYMENT'
          ? await tx.paymentIntent.count({ where: { orderId: order.id } })
          : 0;
      const allowed =
        order.status === 'DRAFT' ||
        order.status === 'QUOTED' ||
        (order.status === 'AWAITING_PAYMENT' &&
          order.paymentStatus === 'PENDING' &&
          paymentIntentCount === 0);
      if (!allowed) throw new ConflictException('Order cannot be cancelled in its current state');
      await this.states.transition(tx, order.id, order.status, 'CANCELLED', userId, body.reason);
      return this.toResponse(
        await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude }),
      );
    });
  }

  public async createQuote(userId: string, orderId: string): Promise<object> {
    const order = await this.owned(userId, orderId);
    if (order.status !== 'DRAFT') throw new ConflictException('Only draft orders may be quoted');
    await this.revalidateLoadedCoverage(order);
    const now = new Date();
    const rule = await this.pricing.applicable(order.currency, now);
    const route = await this.metrics.estimate(order.id, rule.routeDistanceMultiplier.toNumber());
    const price = this.engine.calculate({
      distanceMeters: route.distanceMeters,
      stopCount: order.stops.length,
      hasShoppingStop: order.stops.some((stop) => stop.taskType === 'PURCHASE'),
      rule,
    });
    const estimatedPurchaseReserve = order.stops
      .filter((stop) => stop.taskType === 'PURCHASE')
      .reduce(
        (sum, stop) =>
          sum.add(
            stop.estimatedPurchaseAmount ??
              stop.items.reduce(
                (itemSum, item) => itemSum.add(item.estimatedAmount ?? 0),
                new Prisma.Decimal(0),
              ),
          ),
        new Prisma.Decimal(0),
      )
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    const serviceSubtotal = price.total;
    const amountDue = serviceSubtotal
      .add(estimatedPurchaseReserve)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    const quote = await this.prisma.$transaction(async (tx) => {
      const current = await tx.order.findFirst({ where: { id: orderId, customerUserId: userId } });
      if (!current) throw new NotFoundException('Order not found');
      if (current.status !== 'DRAFT')
        throw new ConflictException('Only draft orders may be quoted');
      const created = await tx.orderQuote.create({
        data: {
          orderId,
          pricingRuleId: rule.id,
          pricingVersion: rule.version,
          currency: rule.currency,
          metricSource: route.source,
          distanceMeters: route.distanceMeters,
          ...price,
          serviceSubtotal,
          estimatedPurchaseReserve,
          amountDue,
          expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
        },
      });
      await tx.order.update({ where: { id: orderId }, data: { quotedTotal: amountDue } });
      await this.states.transition(tx, orderId, 'DRAFT', 'QUOTED', userId);
      return created;
    });
    return this.quoteResponse(quote);
  }

  public async getQuote(userId: string, orderId: string): Promise<object> {
    await this.assertOwned(userId, orderId);
    const quote = await this.prisma.orderQuote.findFirst({
      where: { orderId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    if (!quote) throw new NotFoundException('Quote not found');
    return this.quoteResponse(quote);
  }

  public async confirmQuote(userId: string, orderId: string): Promise<OrderResponse> {
    const confirmed = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, customerUserId: userId },
        include: orderInclude,
      });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status !== 'QUOTED')
        throw new ConflictException('Order is not awaiting quote confirmation');
      const quote = order.quotes[0];
      if (!quote) throw new ConflictException('Order has no current quote');
      if (quote.expiresAt <= new Date()) {
        await this.states.transition(tx, orderId, 'QUOTED', 'EXPIRED', userId, 'Quote expired');
        return null;
      }
      await this.states.transition(tx, orderId, 'QUOTED', 'AWAITING_PAYMENT', userId);
      return this.toResponse(
        await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude }),
      );
    });
    if (!confirmed) throw new ConflictException('Quote has expired');
    return confirmed;
  }

  public toResponse(order: LoadedOrder): OrderResponse {
    return {
      id: order.id,
      status: order.status,
      paymentStatus: order.paymentStatus,
      currency: order.currency,
      deliveryAddress: {
        formattedAddress: order.deliveryFormattedAddress,
        latitude: order.deliveryLatitude.toNumber(),
        longitude: order.deliveryLongitude.toNumber(),
      },
      quotedTotal: order.quotedTotal?.toNumber() ?? null,
      finalTotal: order.finalTotal?.toNumber() ?? null,
      cancellationReason: order.cancellationReason,
      confirmedAt: order.confirmedAt,
      executionStartedAt: order.executionStartedAt,
      completedAt: order.completedAt,
      deliveredAt: order.deliveredAt,
      ...this.customerProgress(order.status),
      assignment: order.assignments[0] ?? null,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      stops: order.stops.map((stop) => ({
        id: stop.id,
        sequence: stop.sequence,
        taskType: stop.taskType,
        title: stop.title,
        formattedAddress: stop.formattedAddress,
        latitude: stop.latitude.toNumber(),
        longitude: stop.longitude.toNumber(),
        customerInstructions: stop.customerInstructions,
        estimatedPurchaseAmount: stop.estimatedPurchaseAmount?.toNumber() ?? null,
        status: stop.status,
        arrivedAt: stop.arrivedAt,
        completedAt: stop.completedAt,
        items: stop.items.map((item) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity.toNumber(),
          notes: item.notes,
          substitutionPolicy: item.substitutionPolicy,
          estimatedAmount: item.estimatedAmount?.toNumber() ?? null,
          status: item.status,
        })),
      })),
      statusHistory: order.statusHistory.map((entry) => ({
        previousStatus: entry.previousStatus,
        newStatus: entry.newStatus,
        reason: entry.reason,
        createdAt: entry.createdAt,
      })),
    };
  }

  private customerProgress(status: string): {
    progress: OrderResponse['progress'];
    nextDisplayState: string;
  } {
    if (status === 'COMPLETED') return { progress: 'COMPLETED', nextDisplayState: 'COMPLETED' };
    if (status === 'IN_PROGRESS')
      return { progress: 'IN_PROGRESS', nextDisplayState: 'DELIVERY_IN_PROGRESS' };
    if (status === 'ASSIGNED')
      return { progress: 'RUNNER_ASSIGNED', nextDisplayState: 'RUNNER_ASSIGNED' };
    if (status === 'PAYMENT_CONFIRMED' || status === 'SEARCHING_FOR_RUNNER') {
      return { progress: 'SEARCHING_FOR_RUNNER', nextDisplayState: 'FINDING_RUNNER' };
    }
    if (['CANCELLED', 'EXPIRED', 'FAILED', 'REFUNDED'].includes(status)) {
      return { progress: 'CANCELLED', nextDisplayState: 'ORDER_CLOSED' };
    }
    return { progress: 'WAITING_FOR_PAYMENT', nextDisplayState: 'PAYMENT_REQUIRED' };
  }

  private async owned(userId: string, orderId: string): Promise<LoadedOrder> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerUserId: userId },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private async assertOwned(userId: string, orderId: string): Promise<void> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerUserId: userId },
      select: { id: true },
    });
    if (!order) throw new NotFoundException('Order not found');
  }

  private assertStops(body: OrderDraftDto): void {
    const expected = body.stops.map((stop) => stop.sequence).sort((a, b) => a - b);
    if (expected.some((sequence, index) => sequence !== index + 1)) {
      throw new BadRequestException('Stop sequences must be unique and contiguous starting at 1');
    }
  }

  private async resolveDestination(
    tx: Prisma.TransactionClient,
    customerId: string,
    body: OrderDraftDto,
  ): Promise<{
    addressId: string | null;
    formattedAddress: string;
    latitude: number;
    longitude: number;
  }> {
    if (body.deliveryAddressId) {
      const address = await tx.address.findFirst({
        where: { id: body.deliveryAddressId, customerId },
      });
      if (!address) throw new NotFoundException('Delivery address not found');
      return {
        addressId: address.id,
        formattedAddress: address.formattedAddress,
        latitude: address.latitude.toNumber(),
        longitude: address.longitude.toNumber(),
      };
    }
    if (
      body.deliveryFormattedAddress === undefined ||
      body.deliveryLatitude === undefined ||
      body.deliveryLongitude === undefined
    ) {
      throw new BadRequestException(
        'A saved delivery address or complete delivery snapshot is required',
      );
    }
    return {
      addressId: null,
      formattedAddress: body.deliveryFormattedAddress,
      latitude: body.deliveryLatitude,
      longitude: body.deliveryLongitude,
    };
  }

  private async validateCoverage(
    latitude: number,
    longitude: number,
    body: OrderDraftDto,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    await this.coverage.requireActiveCoverage(latitude, longitude, tx);
    for (const stop of body.stops) {
      await this.coverage.requireActiveCoverage(stop.latitude, stop.longitude, tx);
    }
  }

  private async revalidateLoadedCoverage(order: LoadedOrder): Promise<void> {
    await this.coverage.requireActiveCoverage(
      order.deliveryLatitude.toNumber(),
      order.deliveryLongitude.toNumber(),
    );
    for (const stop of order.stops) {
      await this.coverage.requireActiveCoverage(
        stop.latitude.toNumber(),
        stop.longitude.toNumber(),
      );
    }
  }

  private stopCreates(body: OrderDraftDto): Prisma.OrderStopCreateWithoutOrderInput[] {
    return body.stops.map((stop) => ({
      sequence: stop.sequence,
      taskType: stop.taskType,
      title: stop.title,
      formattedAddress: stop.formattedAddress,
      latitude: stop.latitude,
      longitude: stop.longitude,
      customerInstructions: stop.customerInstructions,
      estimatedPurchaseAmount: stop.estimatedPurchaseAmount,
      items: {
        create: (stop.items ?? []).map((item) => ({
          name: item.name,
          quantity: item.quantity,
          notes: item.notes,
          substitutionPolicy: item.substitutionPolicy,
          estimatedAmount: item.estimatedAmount,
        })),
      },
    }));
  }

  private quoteResponse(quote: {
    currency: string;
    metricSource: string;
    distanceMeters: number;
    baseFee: Prisma.Decimal;
    distanceFee: Prisma.Decimal;
    stopsFee: Prisma.Decimal;
    shoppingFee: Prisma.Decimal;
    waitingFee: Prisma.Decimal;
    minimumAdjustment: Prisma.Decimal;
    total: Prisma.Decimal;
    serviceSubtotal: Prisma.Decimal;
    estimatedPurchaseReserve: Prisma.Decimal;
    amountDue: Prisma.Decimal;
    expiresAt: Date;
    createdAt: Date;
    pricingVersion: number;
  }): object {
    return {
      currency: quote.currency,
      pricingVersion: quote.pricingVersion,
      metricSource: quote.metricSource,
      distanceMeters: quote.distanceMeters,
      baseFee: quote.baseFee.toNumber(),
      distanceFee: quote.distanceFee.toNumber(),
      stopsFee: quote.stopsFee.toNumber(),
      shoppingFee: quote.shoppingFee.toNumber(),
      waitingFee: quote.waitingFee.toNumber(),
      minimumAdjustment: quote.minimumAdjustment.toNumber(),
      total: quote.total.toNumber(),
      serviceSubtotal: quote.serviceSubtotal.toNumber(),
      estimatedPurchaseReserve: quote.estimatedPurchaseReserve.toNumber(),
      amountDue: quote.amountDue.toNumber(),
      expiresAt: quote.expiresAt,
      createdAt: quote.createdAt,
      expired: quote.expiresAt <= new Date(),
    };
  }
}
