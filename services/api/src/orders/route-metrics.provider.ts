export const ROUTE_METRICS_PROVIDER = Symbol('ROUTE_METRICS_PROVIDER');

export interface RouteMetrics {
  source: 'POSTGIS_ESTIMATE';
  distanceMeters: number;
}

export interface RouteMetricsProvider {
  estimate(orderId: string, multiplier: number): Promise<RouteMetrics>;
}
