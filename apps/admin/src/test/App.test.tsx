import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App, type AdminAppDeps, type MfaSnapshot } from '../App';
import { createTestService } from './factories';

const AAL2: MfaSnapshot = {
  currentLevel: 'aal2',
  nextLevel: 'aal2',
  verifiedFactors: 1,
  verifiedFactorId: 'factor-1',
};

const AAL1_WITH_FACTOR: MfaSnapshot = {
  currentLevel: 'aal1',
  nextLevel: 'aal2',
  verifiedFactors: 1,
  verifiedFactorId: 'factor-1',
};

const NO_FACTOR: MfaSnapshot = {
  currentLevel: 'aal1',
  nextLevel: 'aal1',
  verifiedFactors: 0,
  verifiedFactorId: null,
};

function createDeps(overrides: Partial<AdminAppDeps> = {}): AdminAppDeps {
  const { service } = createTestService();
  return {
    signIn: vi.fn().mockResolvedValue({ ok: true }),
    currentSession: vi.fn().mockResolvedValue(null),
    signOut: vi.fn().mockResolvedValue(undefined),
    mfaStatus: vi.fn().mockResolvedValue({ ok: true, data: AAL2 }),
    enrollTotp: vi.fn().mockResolvedValue({
      ok: true,
      data: { factorId: 'factor-1', qrCode: 'data:image/png;base64,AA', secret: 'SECRET' },
    }),
    submitTotp: vi.fn().mockResolvedValue({ ok: true }),
    createService: vi.fn().mockReturnValue(service),
    ...overrides,
  };
}

describe('App', () => {
  it('shows the admin login when there is no session', async () => {
    render(<App deps={createDeps()} />);

    expect(await screen.findByRole('heading', { name: 'دخول لوحة الإدارة' })).toBeInTheDocument();
  });

  it('opens the console on an aal2 session', async () => {
    const deps = createDeps({ currentSession: vi.fn().mockResolvedValue({ userId: 'admin-1' }) });
    render(<App deps={deps} />);

    expect(
      await screen.findByRole('heading', { name: 'لوحة إدارة سوق كفر الشيخ' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('المدينة: كفر الشيخ')).toBeInTheDocument();
  });

  it('forces enrollment when the admin has no second factor yet', async () => {
    const deps = createDeps({
      currentSession: vi.fn().mockResolvedValue({ userId: 'admin-1' }),
      mfaStatus: vi.fn().mockResolvedValue({ ok: true, data: NO_FACTOR }),
    });
    render(<App deps={deps} />);

    expect(
      await screen.findByRole('heading', { name: 'تفعيل التحقق بخطوتين' }),
    ).toBeInTheDocument();
  });

  it('challenges an aal1 session that already has a factor', async () => {
    const deps = createDeps({
      currentSession: vi.fn().mockResolvedValue({ userId: 'admin-1' }),
      mfaStatus: vi.fn().mockResolvedValue({ ok: true, data: AAL1_WITH_FACTOR }),
    });
    render(<App deps={deps} />);

    expect(await screen.findByRole('heading', { name: 'التحقق بخطوتين' })).toBeInTheDocument();
  });

  it('signs in and reaches the console after a successful challenge', async () => {
    const user = userEvent.setup();
    const deps = createDeps();
    render(<App deps={deps} />);

    await user.type(await screen.findByLabelText('البريد الإلكتروني'), 'admin@kfs.test');
    await user.type(screen.getByLabelText('كلمة المرور'), 'StrongPass123');
    await user.click(screen.getByRole('button', { name: 'دخول' }));

    await waitFor(() =>
      expect(deps.signIn).toHaveBeenCalledWith('admin@kfs.test', 'StrongPass123'),
    );
  });

  it('blocks an account that is not an admin', async () => {
    const { service } = createTestService({
      loadIdentity: async () => {
        throw { message: 'FORBIDDEN' };
      },
    });
    const deps = createDeps({
      currentSession: vi.fn().mockResolvedValue({ userId: 'someone' }),
      createService: vi.fn().mockReturnValue(service),
    });
    render(<App deps={deps} />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('صلاحيتك');
  });

  it('submits the six digit code and enters the console', async () => {
    const user = userEvent.setup();
    const { service } = createTestService();
    let statusCall = 0;
    const deps = createDeps({
      currentSession: vi.fn().mockResolvedValue({ userId: 'admin-1' }),
      mfaStatus: vi.fn().mockImplementation(async () => {
        statusCall += 1;
        return { ok: true, data: statusCall === 1 ? AAL1_WITH_FACTOR : AAL2 };
      }),
      createService: vi.fn().mockReturnValue(service),
    });
    render(<App deps={deps} />);

    const input = await screen.findByLabelText('رمز التحقق');
    await user.type(input, '123456');
    await user.click(screen.getByRole('button', { name: 'تحقق' }));

    await waitFor(() => expect(deps.submitTotp).toHaveBeenCalledWith('factor-1', '123456'));
    expect(
      await screen.findByRole('heading', { name: 'لوحة إدارة سوق كفر الشيخ' }),
    ).toBeInTheDocument();
  });
});
