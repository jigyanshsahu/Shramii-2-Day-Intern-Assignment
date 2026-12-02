import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboard from '../pages/AdminDashboard';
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

describe('AdminDashboard order assignment', () => {
  beforeEach(() => {
    useAuthStore.getState().setAuth('fake-jwt', {
      id: 'user-admin-1',
      name: 'Aarav Mehta',
      email: 'admin@shramii.com',
      role: 'ADMIN',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('allows assigning only PAID orders and awaits payment for CREATED orders', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/orders') {
        return {
          data: {
            orders: [
              {
                id: 'ORD-2001',
                customerId: 'c1',
                customerName: 'Ananya',
                agentId: null,
                agentName: null,
                pickupAddress: 'MG Road',
                dropAddress: 'HSR',
                itemDescription: 'Paid Parcel',
                amount: 300,
                status: 'PAID',
                paymentId: 'pay_1',
                currentLocation: { lat: 12.97, lng: 77.6, updatedAt: '' },
                destinationLocation: { lat: 12.91, lng: 77.64, updatedAt: '' },
                createdAt: '',
                updatedAt: '',
              },
              {
                id: 'ORD-2002',
                customerId: 'c1',
                customerName: 'Ananya',
                agentId: null,
                agentName: null,
                pickupAddress: 'Indiranagar',
                dropAddress: 'Koramangala',
                itemDescription: 'Unpaid Parcel',
                amount: 200,
                status: 'CREATED',
                paymentId: null,
                currentLocation: { lat: 12.97, lng: 77.6, updatedAt: '' },
                destinationLocation: { lat: 12.91, lng: 77.64, updatedAt: '' },
                createdAt: '',
                updatedAt: '',
              },
            ],
          },
        };
      }
      return {
        data: {
          agents: [{ id: 'agent-1', name: 'Rohan Verma', email: 'a@shramii.com', role: 'AGENT' }],
        },
      };
    });

    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
      data: { order: { id: 'ORD-2001', status: 'ASSIGNED' } },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AdminDashboard />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('ORD-2001')).toBeInTheDocument();
    expect(screen.getByText('Awaiting payment')).toBeInTheDocument();

    const assignButtons = screen.getAllByRole('button', { name: /assign/i });
    expect(assignButtons).toHaveLength(1);

    await user.click(assignButtons[0]);
    expect(patchSpy).toHaveBeenCalledWith('/orders/ORD-2001/assign', { agentId: 'agent-1' });
  });
});
