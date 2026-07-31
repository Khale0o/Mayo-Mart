import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { Prisma, PricingRule } from '../generated/prisma/client';
import type { CreatePricingRuleDto, UpdatePricingRuleDto } from './pricing.dto';

@Injectable()
export class PricingService {
  public constructor(private readonly prisma: PrismaService) {}

  public list(): Promise<PricingRule[]> {
    return this.prisma.pricingRule.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  }

  public async get(id: string): Promise<PricingRule> {
    const rule = await this.prisma.pricingRule.findUnique({ where: { id } });
    if (!rule) throw new NotFoundException('Pricing rule not found');
    return rule;
  }

  public async create(actorUserId: string, body: CreatePricingRuleDto): Promise<PricingRule> {
    this.assertPeriod(body.effectiveFrom, body.effectiveTo);
    try {
      return await this.prisma.pricingRule.create({
        data: {
          ...body,
          effectiveFrom: new Date(body.effectiveFrom),
          effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : null,
          createdByUserId: actorUserId,
          status: 'DRAFT',
        },
      });
    } catch (error) {
      this.mapConstraint(error);
    }
  }

  public async update(id: string, body: UpdatePricingRuleDto): Promise<PricingRule> {
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException('At least one pricing field is required');
    }
    const current = await this.get(id);
    if (current.status === 'ACTIVE' || current.status === 'ARCHIVED') {
      throw new ConflictException('Active or archived pricing rules cannot be edited');
    }
    const from = body.effectiveFrom ?? current.effectiveFrom.toISOString();
    const to = body.effectiveTo ?? current.effectiveTo?.toISOString();
    this.assertPeriod(from, to);
    try {
      return await this.prisma.pricingRule.update({
        where: { id },
        data: {
          ...body,
          ...(body.effectiveFrom ? { effectiveFrom: new Date(body.effectiveFrom) } : {}),
          ...(body.effectiveTo ? { effectiveTo: new Date(body.effectiveTo) } : {}),
        },
      });
    } catch (error) {
      this.mapConstraint(error);
    }
  }

  public activate(id: string, actorUserId: string): Promise<PricingRule> {
    return this.changeStatus(id, actorUserId, 'ACTIVE');
  }

  public deactivate(id: string, actorUserId: string): Promise<PricingRule> {
    return this.changeStatus(id, actorUserId, 'INACTIVE');
  }

  public async applicable(
    currency: string,
    at: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<PricingRule> {
    const client = tx ?? this.prisma;
    const rule = await client.pricingRule.findFirst({
      where: {
        currency,
        status: 'ACTIVE',
        effectiveFrom: { lte: at },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
      },
      orderBy: [{ effectiveFrom: 'desc' }, { version: 'desc' }],
    });
    if (!rule) throw new ConflictException('No active pricing rule is currently applicable');
    return rule;
  }

  private async changeStatus(
    id: string,
    actorUserId: string,
    target: 'ACTIVE' | 'INACTIVE',
  ): Promise<PricingRule> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.pricingRule.findUnique({ where: { id } });
        if (!current) throw new NotFoundException('Pricing rule not found');
        const allowed =
          target === 'ACTIVE'
            ? current.status === 'DRAFT' || current.status === 'INACTIVE'
            : current.status === 'ACTIVE';
        if (!allowed) throw new ConflictException(`Pricing rule cannot transition to ${target}`);
        const changed = await tx.pricingRule.updateMany({
          where: { id, status: current.status },
          data: { status: target },
        });
        if (changed.count !== 1) throw new ConflictException('Pricing rule changed concurrently');
        const rule = await tx.pricingRule.findUniqueOrThrow({ where: { id } });
        await tx.auditLog.create({
          data: {
            actorUserId,
            action: target === 'ACTIVE' ? 'PRICING_RULE_ACTIVATED' : 'PRICING_RULE_DEACTIVATED',
            entityType: 'PricingRule',
            entityId: id,
            beforeData: { status: current.status },
            afterData: { status: target },
          },
        });
        return rule;
      });
    } catch (error) {
      this.mapConstraint(error);
    }
  }

  private assertPeriod(from: string, to?: string): void {
    if (to && new Date(to) <= new Date(from)) {
      throw new BadRequestException('effectiveTo must be later than effectiveFrom');
    }
  }

  private mapConstraint(error: unknown): never {
    if (error instanceof ConflictException || error instanceof NotFoundException) throw error;
    if (typeof error === 'object' && error && 'code' in error) {
      throw new ConflictException(
        'Pricing rule conflicts with an existing version or active period',
      );
    }
    throw error;
  }
}
