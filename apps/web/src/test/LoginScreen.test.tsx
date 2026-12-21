import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LoginScreen } from '../components/LoginScreen';

describe('LoginScreen', () => {
  it('submits the trimmed email and the password', async () => {
    const onSubmit = vi.fn(async () => ({ ok: true }));
    render(<LoginScreen onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('البريد الإلكتروني'), ' owner@example.com ');
    await userEvent.type(screen.getByLabelText('كلمة المرور'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'دخول' }));

    expect(onSubmit).toHaveBeenCalledWith('owner@example.com', 'secret123');
  });

  it('shows the Arabic reason a login failed', async () => {
    const onSubmit = vi.fn(async () => ({
      ok: false,
      message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
    }));
    render(<LoginScreen onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('البريد الإلكتروني'), 'owner@example.com');
    await userEvent.type(screen.getByLabelText('كلمة المرور'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'دخول' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'البريد الإلكتروني أو كلمة المرور غير صحيحة',
    );
  });
});
