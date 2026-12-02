import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import CustomerDashboard from '../pages/CustomerDashboard';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';

vi.mock('../api/socket', () => ({
  createAuthenticatedSocket: () => ({
    on: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    io: { on: vi.fn() },
  }),
}));

const sampleOrder = {
  id: 'ORD-9999',
  customerId: 'user-customer-1',
  customerName: 'Ananya Sharma',
  agentId: null,
  agentName: null,
  pickupAddress: 'MG Road',
  dropAddress: 'HSR Layout',
  itemDescription: 'Test Laptop Parcel',
  amount: 499,
  status: 'CREATED' as const,
  paymentId: null,
  currentLocation: { lat: 12.97, lng: 77.6, updatedAt: new Date().toISOString() },
  destinationLocation: { lat: 12.91, lng: 77.64, updatedAt: new Date().toISOString() },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <CustomerDashboard />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CustomerDashboard', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_STRIPE_PUBLISHABLE_KEY', 'pk_test_placeholder');
    useAuthStore.getState().setAuth('fake-jwt', {
      id: 'user-customer-1',
      name: 'Ananya Sharma',
      email: 'customer@shramii.com',
      role: 'CUSTOMER',
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('renders fetched orders with status badges', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: { orders: [sampleOrder] } });
    renderDashboard();

    expect(await screen.findByText('ORD-9999')).toBeInTheDocument();
    expect(screen.getByText('Test Laptop Parcel')).toBeInTheDocument();
    expect(screen.getByText('CREATED')).toBeInTheDocument();
  });

  it('shows Stripe payment failure and modal success states', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { orders: [sampleOrder] } });
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new Error('Stripe test card declined (card_declined)'))
      .mockResolvedValueOnce({
        data: { order: { ...sampleOrder, status: 'PAID', paymentId: 'pi_stripe_test_123' } },
      });

    renderDashboard();

    await screen.findByText('ORD-9999');
    await user.click(screen.getByRole('button', { name: /simulate fail/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/declined/i);

    await user.click(screen.getByRole('button', { name: /pay ₹499 \(stripe test\)/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^pay ₹499$/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/pi_stripe_test_123/i);
    expect(postSpy).toHaveBeenCalledTimes(2);
  });
});
