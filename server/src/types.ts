export type Role = 'ADMIN' | 'AGENT' | 'CUSTOMER';

export type OrderStatus = 'CREATED' | 'PAID' | 'ASSIGNED' | 'DELIVERED';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface Coordinates {
  lat: number;
  lng: number;
  updatedAt: string;
}

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  agentId: string | null;
  agentName: string | null;
  pickupAddress: string;
  dropAddress: string;
  itemDescription: string;
  amount: number;
  status: OrderStatus;
  paymentId: string | null;
  pickupLocation?: Coordinates;
  currentLocation: Coordinates;
  destinationLocation: Coordinates;
  createdAt: string;
  updatedAt: string;
}

export interface Database {
  users: User[];
  orders: Order[];
}
