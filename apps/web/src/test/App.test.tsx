import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App, type MerchantAppDeps } from '../App';
import { makeOrder, makeService, makeSubscriptionFactory, restaurant } from './factories';

function makeDeps(overrides: Partial<MerchantAppDeps> = {}): MerchantAppDeps {
  const service = makeService({
    loadBoard: vi.fn(async () => ({ ok: true as const, data: [makeOrder()] })),
  });
  const factory = makeSubscriptionFactory();
  return {
    signIn: vi.fn(async () => ({ ok: true })),
    currentSession: vi.fn(async () => ({ userId: 'u1', email: 'owner@example.com' })),
    signOut: vi.fn(async () => undefined),
    loadRestaurants: vi.fn(async () => ({ ok: true as const, data: [restaurant] })),
    createService: vi.fn(() => service),
    subscribe: vi.fn((_userId, _restaurantId, handlers) => factory.subscribe(handlers)),
    ...overrides,
  };
}

describe('App', () => {
  it('asks for a sign-in when there is no session', async () => {
    render(<App deps={makeDeps({ currentSession: vi.fn(async () => null) })} />);

    expect(await screen.findByLabelText('البريد الإلكتروني')).toBeInTheDocument();
  });

  it('opens the board for a member of exactly one restaurant', async () => {
    render(<App deps={makeDeps()} />);

    expect(await screen.findByText('مطعم البركة')).toBeInTheDocument();
    expect(await screen.findByText('KFS-000001')).toBeInTheDocument();
  });

  it('explains an account that belongs to no restaurant', async () => {
    render(
      <App
        deps={makeDeps({ loadRestaurants: vi.fn(async () => ({ ok: true as const, data: [] })) })}
      />,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('هذا الحساب غير مرتبط بأي مطعم');
  });

  it('lets a member of two restaurants choose one', async () => {
    const second = {
      ...restaurant,
      id: 'f2000000-0000-0000-0000-000000000002',
      name: 'مطعم النيل',
    };
    const deps = makeDeps({
      loadRestaurants: vi.fn(async () => ({ ok: true as const, data: [restaurant, second] })),
    });
    render(<App deps={deps} />);

    await userEvent.click(await screen.findByRole('button', { name: /مطعم النيل/ }));

    expect(await screen.findByText('مطعم النيل')).toBeInTheDocument();
    expect(deps.subscribe).toHaveBeenCalledWith(
      'u1',
      'f2000000-0000-0000-0000-000000000002',
      expect.anything(),
    );
  });

  it('signs in and lands on the board', async () => {
    let session: { userId: string; email: string | null } | null = null;
    const deps = makeDeps({
      currentSession: vi.fn(async () => session),
      signIn: vi.fn(async () => {
        session = { userId: 'u1', email: 'owner@example.com' };
        return { ok: true };
      }),
    });
    render(<App deps={deps} />);

    await userEvent.type(await screen.findByLabelText('البريد الإلكتروني'), 'owner@example.com');
    await userEvent.type(screen.getByLabelText('كلمة المرور'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'دخول' }));

    await waitFor(() => expect(deps.loadRestaurants).toHaveBeenCalledWith('u1'));
    expect(await screen.findByText('مطعم البركة')).toBeInTheDocument();
  });
});
