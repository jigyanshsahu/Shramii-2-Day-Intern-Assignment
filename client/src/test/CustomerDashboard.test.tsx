import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import CustomerDashboard from '../pages/CustomerDashboard';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';

describe('CustomerDashboard order list', () => {
  beforeEach(() => {
    useAuthStore.getState().setAuth('fake-jwt', {
      id: 'user-customer-1',
      name: 'Ananya Sharma',
      email: 'customer@shramii.com',
      role: 'CUSTOMER',
    });
  });

  it('renders fetched orders with status badges', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        orders: [
          {
            id: 'ORD-9999',
            customerId: 'user-customer-1',
            customerName: 'Ananya Sharma',
            agentId: null,
            agentName: null,
            pickupAddress: 'MG Road',
            dropAddress: 'HSR Layout',
            itemDescription: 'Test Laptop Parcel',
            amount: 499,
            status: 'CREATED',
            paymentId: null,
            currentLocation: { lat: 12.97, lng: 77.6, updatedAt: new Date().toISOString() },
            destinationLocation: { lat: 12.91, lng: 77.64, updatedAt: new Date().toISOString() },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CustomerDashboard />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('ORD-9999')).toBeInTheDocument();
    expect(screen.getByText('Test Laptop Parcel')).toBeInTheDocument();
    expect(screen.getByText('CREATED')).toBeInTheDocument();
  });
});
