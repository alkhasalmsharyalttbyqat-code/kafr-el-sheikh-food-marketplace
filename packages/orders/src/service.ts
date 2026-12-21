import type { OrderStatus } from '@kfs/shared';
import { errorMessageAr, mapGatewayError, type OrderErrorCode } from './errors';
import type { MerchantOrder, OrderContact, OrderDetails, RestaurantSummary } from './types';

export interface OrderSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export interface OrderFailure {
  readonly ok: false;
  readonly code: OrderErrorCode;
  readonly messageAr: string;
}

export type OrderResult<T> = OrderSuccess<T> | OrderFailure;

export interface UpdateStatusInput {
  readonly orderId: string;
  readonly status: OrderStatus;
  readonly note?: string | null;
}

export interface CancelOrderInput {
  readonly orderId: string;
  readonly reason: string;
}

export interface MerchantOrdersGateway {
  listRestaurants(): Promise<readonly RestaurantSummary[]>;
  listBoard(restaurantId: string): Promise<readonly MerchantOrder[]>;
  loadDetails(orderId: string): Promise<OrderDetails>;
  loadContact(orderId: string): Promise<OrderContact>;
  /** Runs the RPC and returns the re-read row, or null when the re-read failed. */
  updateStatus(input: UpdateStatusInput): Promise<MerchantOrder | null>;
  cancelOrder(input: CancelOrderInput): Promise<MerchantOrder | null>;
}

/** The database refuses a reason shorter than three characters. */
export const MIN_REASON_LENGTH = 3;
export const MAX_NOTE_LENGTH = 300;

const REASON_REQUIRED: readonly OrderStatus[] = ['cancelled', 'rejected'];

export function failure(code: OrderErrorCode): OrderFailure {
  return { ok: false, code, messageAr: errorMessageAr(code) };
}

export interface MerchantOrdersService {
  loadRestaurants(): Promise<OrderResult<readonly RestaurantSummary[]>>;
  loadBoard(restaurantId: string): Promise<OrderResult<readonly MerchantOrder[]>>;
  loadDetails(orderId: string): Promise<OrderResult<OrderDetails>>;
  loadContact(orderId: string): Promise<OrderResult<OrderContact>>;
  changeStatus(input: UpdateStatusInput): Promise<OrderResult<MerchantOrder | null>>;
  cancel(input: CancelOrderInput): Promise<OrderResult<MerchantOrder | null>>;
}

export function createMerchantOrdersService(options: {
  readonly gateway: MerchantOrdersGateway;
}): MerchantOrdersService {
  const { gateway } = options;

  async function guard<T>(work: () => Promise<T>): Promise<OrderResult<T>> {
    try {
      return { ok: true, data: await work() };
    } catch (error) {
      return failure(mapGatewayError(error as { code?: string; message?: string }));
    }
  }

  return {
    loadRestaurants: () => guard(() => gateway.listRestaurants()),

    loadBoard: (restaurantId) => guard(() => gateway.listBoard(restaurantId)),

    loadDetails: (orderId) => guard(() => gateway.loadDetails(orderId)),

    loadContact: (orderId) => guard(() => gateway.loadContact(orderId)),

    async changeStatus(input) {
      const note = input.note?.trim() ?? '';
      if (REASON_REQUIRED.includes(input.status) && note.length < MIN_REASON_LENGTH) {
        return failure('reason_required');
      }
      if (note.length > MAX_NOTE_LENGTH) {
        return failure('invalid_input');
      }
      return guard(() =>
        gateway.updateStatus({
          orderId: input.orderId,
          status: input.status,
          note: note === '' ? null : note,
        }),
      );
    },

    async cancel(input) {
      const reason = input.reason.trim();
      if (reason.length < MIN_REASON_LENGTH) {
        return failure('reason_required');
      }
      if (reason.length > MAX_NOTE_LENGTH) {
        return failure('invalid_input');
      }
      return guard(() => gateway.cancelOrder({ orderId: input.orderId, reason }));
    },
  };
}
