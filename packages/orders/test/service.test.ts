import { describe, expect, it, vi } from 'vitest';
import type { MerchantOrdersGateway, UpdateStatusInput } from '../src/service';
import { createMerchantOrdersService } from '../src/service';
import type { MerchantOrder } from '../src/types';
import { buildOrder } from './helpers';

function gatewayStub(overrides: Partial<MerchantOrdersGateway> = {}): MerchantOrdersGateway {
  return {
    listRestaurants: vi.fn(async () => []),
    listBoard: vi.fn(async () => []),
    loadDetails: vi.fn(async () => ({ order: buildOrder(), lines: [], timeline: [] })),
    loadContact: vi.fn(async () => ({ fullName: null, phone: null })),
    updateStatus: vi.fn(async () => buildOrder({ status: 'confirmed' })),
    cancelOrder: vi.fn(async () => buildOrder({ status: 'cancelled' })),
    ...overrides,
  };
}

describe('changeStatus', () => {
  it('refuses a cancellation without a reason before touching the network', async () => {
    const gateway = gatewayStub();
    const service = createMerchantOrdersService({ gateway });

    const result = await service.changeStatus({
      orderId: 'x',
      status: 'cancelled',
      note: '  ',
    });

    expect(result).toMatchObject({ ok: false, code: 'reason_required' });
    expect(gateway.updateStatus).not.toHaveBeenCalled();
  });

  it('passes a trimmed note through', async () => {
    const gateway = gatewayStub();
    const service = createMerchantOrdersService({ gateway });

    const result = await service.changeStatus({
      orderId: 'x',
      status: 'rejected',
      note: '  المطبخ مغلق  ',
    });

    expect(result.ok).toBe(true);
    const call = (gateway.updateStatus as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[0] as UpdateStatusInput;
    expect(call.note).toBe('المطبخ مغلق');
  });

  it('sends a null note for the forward steps', async () => {
    const gateway = gatewayStub();
    const service = createMerchantOrdersService({ gateway });

    await service.changeStatus({ orderId: 'x', status: 'confirmed' });

    const call = (gateway.updateStatus as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[0] as UpdateStatusInput;
    expect(call.note).toBeNull();
  });

  it('translates a refused transition into Arabic', async () => {
    const gateway = gatewayStub({
      updateStatus: vi.fn(async () => {
        throw { code: '23514', message: 'ORDER_TRANSITION_NOT_ALLOWED' };
      }),
    });
    const service = createMerchantOrdersService({ gateway });

    const result = await service.changeStatus({ orderId: 'x', status: 'delivered' });

    expect(result).toMatchObject({ ok: false, code: 'invalid_transition' });
    if (!result.ok) expect(result.messageAr).toContain('لا يمكن');
  });

  it('reports an order taken by another device', async () => {
    const gateway = gatewayStub({
      updateStatus: vi.fn(async () => {
        throw { code: '23514', message: 'STATUS_UNCHANGED' };
      }),
    });
    const service = createMerchantOrdersService({ gateway });

    const result = await service.changeStatus({ orderId: 'x', status: 'confirmed' });

    expect(result).toMatchObject({ ok: false, code: 'unchanged' });
  });

  it('accepts a null re-read after a successful write', async () => {
    const gateway = gatewayStub({ updateStatus: vi.fn(async () => null) });
    const service = createMerchantOrdersService({ gateway });

    const result = await service.changeStatus({ orderId: 'x', status: 'preparing' });

    expect(result).toEqual({ ok: true, data: null });
  });
});

describe('cancel', () => {
  it('rejects a reason shorter than three characters', async () => {
    const gateway = gatewayStub();
    const service = createMerchantOrdersService({ gateway });

    const result = await service.cancel({ orderId: 'x', reason: 'لا' });

    expect(result).toMatchObject({ ok: false, code: 'reason_required' });
    expect(gateway.cancelOrder).not.toHaveBeenCalled();
  });

  it('cancels with a valid reason', async () => {
    const gateway = gatewayStub();
    const service = createMerchantOrdersService({ gateway });

    const result = await service.cancel({ orderId: 'x', reason: 'العميل طلب الإلغاء' });

    expect(result.ok).toBe(true);
  });
});

describe('reads', () => {
  it('maps a dead connection on the board', async () => {
    const gateway = gatewayStub({
      listBoard: vi.fn(async () => {
        throw { message: 'Failed to fetch' };
      }),
    });
    const service = createMerchantOrdersService({ gateway });

    const result = await service.loadBoard('r1');

    expect(result).toMatchObject({ ok: false, code: 'network' });
  });

  it('returns the details untouched', async () => {
    const order: MerchantOrder = buildOrder();
    const gateway = gatewayStub({
      loadDetails: vi.fn(async () => ({ order, lines: [], timeline: [] })),
    });
    const service = createMerchantOrdersService({ gateway });

    const result = await service.loadDetails(order.id);

    expect(result).toEqual({ ok: true, data: { order, lines: [], timeline: [] } });
  });
});
