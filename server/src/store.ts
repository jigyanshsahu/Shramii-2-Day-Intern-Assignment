import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type { Database, Order, User } from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function createSeedData(): Database {
  const passwordHash = bcrypt.hashSync('Password123!', 10);

  const users: User[] = [
    {
      id: 'user-admin-1',
      name: 'Aarav Mehta (Admin)',
      email: 'admin@shramii.com',
      passwordHash,
      role: 'ADMIN',
    },
    {
      id: 'user-agent-1',
      name: 'Rohan Verma',
      email: 'agent@shramii.com',
      passwordHash,
      role: 'AGENT',
    },
    {
      id: 'user-agent-2',
      name: 'Priya Nair',
      email: 'agent2@shramii.com',
      passwordHash,
      role: 'AGENT',
    },
    {
      id: 'user-customer-1',
      name: 'Ananya Sharma',
      email: 'customer@shramii.com',
      passwordHash,
      role: 'CUSTOMER',
    },
  ];

  const now = new Date().toISOString();

  const orders: Order[] = [
    {
      id: 'ORD-1001',
      customerId: 'user-customer-1',
      customerName: 'Ananya Sharma',
      agentId: 'user-agent-1',
      agentName: 'Rohan Verma',
      pickupAddress: 'Indiranagar 100 Feet Rd, Bengaluru',
      dropAddress: 'Koramangala 4th Block, Bengaluru',
      itemDescription: 'Electronics Parcel (Laptop Charger & Hub)',
      amount: 499,
      status: 'ASSIGNED',
      paymentId: 'pay_mock_1001',
      currentLocation: { lat: 12.9716, lng: 77.6412, updatedAt: now },
      destinationLocation: { lat: 12.9352, lng: 77.6245, updatedAt: now },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ORD-1002',
      customerId: 'user-customer-1',
      customerName: 'Ananya Sharma',
      agentId: null,
      agentName: null,
      pickupAddress: 'MG Road Metro Station, Bengaluru',
      dropAddress: 'HSR Layout Sector 2, Bengaluru',
      itemDescription: 'Document Envelope (Signed Contracts)',
      amount: 249,
      status: 'PAID',
      paymentId: 'pay_mock_1002',
      currentLocation: { lat: 12.9756, lng: 77.6066, updatedAt: now },
      destinationLocation: { lat: 12.9121, lng: 77.6446, updatedAt: now },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ORD-1003',
      customerId: 'user-customer-1',
      customerName: 'Ananya Sharma',
      agentId: 'user-agent-2',
      agentName: 'Priya Nair',
      pickupAddress: 'Jayanagar 4th Block, Bengaluru',
      dropAddress: 'Whitefield ITPL, Bengaluru',
      itemDescription: 'Medical Supplies Box',
      amount: 799,
      status: 'DELIVERED',
      paymentId: 'pay_mock_1003',
      currentLocation: { lat: 12.9855, lng: 77.7363, updatedAt: now },
      destinationLocation: { lat: 12.9855, lng: 77.7363, updatedAt: now },
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { users, orders };
}

export function loadDb(): Database {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedData();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw) as Database;
}

export function saveDb(db: Database): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}
