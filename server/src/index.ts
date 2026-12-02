import './env.js';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { Server as SocketIOServer } from 'socket.io';
import { loadDb, saveDb } from './store.js';
import { authenticate, requireRole, signToken, verifyToken, type AuthPayload } from './middleware/auth.js';
import type { Order, Role, User } from './types.js';

const PORT = Number(process.env.PORT) || 4000;
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const CLIENT_ORIGIN = allowedOrigins[0] || 'http://localhost:5173';
const corsOrigin = allowedOrigins.length <= 1 ? CLIENT_ORIGIN : allowedOrigins;

const app = express();
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json());

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PATCH'],
    credentials: true,
  },
});

// Root & health check
app.get('/', (_req, res) => {
  res.json({ service: 'shramii-mock-server', status: 'ok', health: '/api/health' });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth: Signup
app.post('/api/auth/signup', (req, res) => {
  const { name, email, password, role } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    role?: Role;
  };

  if (!name || !email || !password || !role) {
    res.status(400).json({ message: 'Name, email, password, and role are required' });
    return;
  }

  if (!['AGENT', 'CUSTOMER'].includes(role)) {
    res.status(400).json({ message: 'Public signup is restricted to CUSTOMER or AGENT roles' });
    return;
  }

  const db = loadDb();
  const normalizedEmail = email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ message: 'An account with this email already exists' });
    return;
  }

  const newUser: User = {
    id: `user-${Date.now()}`,
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: bcrypt.hashSync(password, 10),
    role,
  };

  db.users.push(newUser);
  saveDb(db);

  const token = signToken({
    userId: newUser.id,
    email: newUser.email,
    name: newUser.name,
    role: newUser.role,
  });

  res.status(201).json({
    token,
    user: {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
    },
  });
});

// Auth: Login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    res.status(400).json({ message: 'Email and password are required' });
    return;
  }

  const db = loadDb();
  const normalizedEmail = email.trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    res.status(401).json({ message: 'Invalid email or password' });
    return;
  }

  const token = signToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

// Auth: Current user
app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// Agents list (ADMIN only)
app.get('/api/agents', authenticate, requireRole('ADMIN'), (_req, res) => {
  const db = loadDb();
  const agents = db.users
    .filter((u) => u.role === 'AGENT')
    .map(({ id, name, email, role }) => ({ id, name, email, role }));
  res.json({ agents });
});

// Orders: List (role-scoped)
app.get('/api/orders', authenticate, (req, res) => {
  const db = loadDb();
  const user = req.user!;
  let orders: Order[] = db.orders;

  if (user.role === 'CUSTOMER') {
    orders = db.orders.filter((o) => o.customerId === user.userId);
  } else if (user.role === 'AGENT') {
    orders = db.orders.filter((o) => o.agentId === user.userId);
  }

  res.json({ orders: [...orders].reverse() });
});

function canAccessOrder(user: AuthPayload, order: Order): boolean {
  if (user.role === 'ADMIN') return true;
  if (user.role === 'CUSTOMER') return order.customerId === user.userId;
  return order.agentId === user.userId;
}

// Orders: Get single order
app.get('/api/orders/:id', authenticate, (req, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return;
  }

  if (!canAccessOrder(req.user!, order)) {
    res.status(403).json({ message: 'Forbidden: you cannot access this order' });
    return;
  }

  res.json({ order });
});

function isValidLatLng(coord: unknown): coord is { lat: number; lng: number } {
  if (!coord || typeof coord !== 'object') return false;
  const c = coord as { lat?: unknown; lng?: unknown };
  return (
    typeof c.lat === 'number' &&
    typeof c.lng === 'number' &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    c.lat >= -90 &&
    c.lat <= 90 &&
    c.lng >= -180 &&
    c.lng <= 180
  );
}

// Orders: Create (CUSTOMER only)
app.post('/api/orders', authenticate, requireRole('CUSTOMER'), (req, res) => {
  const { pickupAddress, dropAddress, itemDescription, amount, pickupLocation, dropLocation } =
    req.body as {
      pickupAddress?: string;
      dropAddress?: string;
      itemDescription?: string;
      amount?: number;
      pickupLocation?: { lat: number; lng: number };
      dropLocation?: { lat: number; lng: number };
    };

  if (!pickupAddress || !dropAddress || !itemDescription || !amount || amount <= 0) {
    res.status(400).json({ message: 'Valid pickup, drop, item description, and amount are required' });
    return;
  }

  const db = loadDb();
  const now = new Date().toISOString();
  const pickupCoords = isValidLatLng(pickupLocation)
    ? { lat: Number(pickupLocation.lat.toFixed(6)), lng: Number(pickupLocation.lng.toFixed(6)), updatedAt: now }
    : { lat: 12.9716, lng: 77.5946, updatedAt: now };
  const dropCoords = isValidLatLng(dropLocation)
    ? { lat: Number(dropLocation.lat.toFixed(6)), lng: Number(dropLocation.lng.toFixed(6)), updatedAt: now }
    : { lat: 12.9352, lng: 77.6245, updatedAt: now };

  const newOrder: Order = {
    id: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
    customerId: req.user!.userId,
    customerName: req.user!.name,
    agentId: null,
    agentName: null,
    pickupAddress: pickupAddress.trim(),
    dropAddress: dropAddress.trim(),
    itemDescription: itemDescription.trim(),
    amount: Number(amount),
    status: 'CREATED',
    paymentId: null,
    pickupLocation: pickupCoords,
    currentLocation: pickupCoords,
    destinationLocation: dropCoords,
    createdAt: now,
    updatedAt: now,
  };

  db.orders.push(newOrder);
  saveDb(db);
  res.status(201).json({ order: newOrder });
});

function hasRealStripeKey(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || '';
  return key.startsWith('sk_test_') && !key.includes('placeholder') && !key.includes('mock');
}

// Orders: Create Stripe Checkout Session (or fall back to mock modal in test mode)
app.post('/api/orders/:id/stripe-session', authenticate, requireRole('CUSTOMER'), async (req, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);

  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return;
  }
  if (order.customerId !== req.user!.userId) {
    res.status(403).json({ message: 'Forbidden' });
    return;
  }
  if (order.status !== 'CREATED') {
    res.status(400).json({ message: 'Order is already paid' });
    return;
  }

  if (!hasRealStripeKey()) {
    res.json({ mode: 'mock_modal' });
    return;
  }

  try {
    const params = new URLSearchParams({
      mode: 'payment',
      success_url: `${CLIENT_ORIGIN}/customer?payment=success&order_id=${order.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${CLIENT_ORIGIN}/customer?payment=cancelled&order_id=${order.id}`,
      'line_items[0][price_data][currency]': 'inr',
      'line_items[0][price_data][product_data][name]': `Shramii Delivery ${order.id}`,
      'line_items[0][price_data][product_data][description]': order.itemDescription,
      'line_items[0][price_data][unit_amount]': String(Math.round(order.amount * 100)),
      'line_items[0][quantity]': '1',
      'metadata[orderId]': order.id,
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const session = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !session.url) {
      res.status(502).json({ message: session.error?.message || 'Failed to create Stripe session' });
      return;
    }
    res.json({ mode: 'stripe_hosted', url: session.url });
  } catch {
    res.status(502).json({ message: 'Failed to reach Stripe API' });
  }
});

// Orders: Verify real Stripe Checkout Session on redirect return
app.post('/api/orders/:id/stripe-verify', authenticate, requireRole('CUSTOMER'), async (req, res) => {
  const { sessionId } = (req.body || {}) as { sessionId?: string };
  if (!sessionId || !hasRealStripeKey()) {
    res.status(400).json({ message: 'Valid Stripe sessionId is required' });
    return;
  }

  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return;
  }
  if (order.customerId !== req.user!.userId) {
    res.status(403).json({ message: 'Forbidden' });
    return;
  }

  try {
    const stripeRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      { headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } }
    );
    const session = (await stripeRes.json()) as {
      payment_status?: string;
      payment_intent?: string;
      metadata?: { orderId?: string };
    };

    if (!stripeRes.ok || session.payment_status !== 'paid' || session.metadata?.orderId !== order.id) {
      res.status(402).json({ message: 'Stripe payment could not be verified' });
      return;
    }

    order.status = 'PAID';
    order.paymentId = session.payment_intent || sessionId;
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ order });
  } catch {
    res.status(502).json({ message: 'Failed to verify Stripe session' });
  }
});

// Orders: Stripe Test Mode Payment Simulation (CUSTOMER only)
app.post('/api/orders/:id/pay', authenticate, requireRole('CUSTOMER'), (req, res) => {
  const { simulateFailure } = (req.body || {}) as { simulateFailure?: boolean };
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);

  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return;
  }
  if (order.customerId !== req.user!.userId) {
    res.status(403).json({ message: 'Forbidden' });
    return;
  }
  if (order.status !== 'CREATED') {
    res.status(400).json({ message: 'Order is already paid' });
    return;
  }
  if (simulateFailure) {
    res.status(402).json({ message: 'Stripe test card declined (card_declined)' });
    return;
  }

  order.status = 'PAID';
  order.paymentId = `pi_stripe_test_${Date.now()}`;
  order.updatedAt = new Date().toISOString();
  saveDb(db);

  res.json({ order });
});

// Orders: Assign Agent (ADMIN only)
app.patch('/api/orders/:id/assign', authenticate, requireRole('ADMIN'), (req, res) => {
  const { agentId } = req.body as { agentId?: string };
  if (!agentId) {
    res.status(400).json({ message: 'agentId is required' });
    return;
  }

  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return;
  }
  if (order.status !== 'PAID') {
    res.status(400).json({ message: 'Only PAID orders can be assigned to an agent' });
    return;
  }

  const agent = db.users.find((u) => u.id === agentId && u.role === 'AGENT');
  if (!agent) {
    res.status(404).json({ message: 'Agent not found' });
    return;
  }

  order.agentId = agent.id;
  order.agentName = agent.name;
  order.status = 'ASSIGNED';
  order.updatedAt = new Date().toISOString();
  saveDb(db);

  io.emit('order:status', {
    orderId: order.id,
    status: order.status,
    agentName: order.agentName,
  });

  res.json({ order });
});

// Orders: Mark Delivered (AGENT only)
app.patch('/api/orders/:id/deliver', authenticate, requireRole('AGENT'), (req, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return;
  }
  if (order.agentId !== req.user!.userId) {
    res.status(403).json({ message: 'Forbidden: order is not assigned to you' });
    return;
  }

  order.status = 'DELIVERED';
  order.currentLocation = { ...order.destinationLocation, updatedAt: new Date().toISOString() };
  order.updatedAt = new Date().toISOString();
  saveDb(db);

  io.emit('order:status', {
    orderId: order.id,
    status: order.status,
  });

  res.json({ order });
});

// Socket.IO JWT authentication
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || !token) {
    next(new Error('Unauthorized'));
    return;
  }
  try {
    socket.data.user = verifyToken(token);
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

// Socket.IO live tracking
io.on('connection', (socket) => {
  const user = socket.data.user as AuthPayload;

  socket.on('join:order', (orderId: string) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order || !canAccessOrder(user, order)) return;
    socket.join(`order:${orderId}`);
  });

  socket.on('leave:order', (orderId: string) => {
    socket.leave(`order:${orderId}`);
  });

  socket.on('agent:location', (payload: { orderId: string; lat: number; lng: number }) => {
    if (
      user.role !== 'AGENT' ||
      typeof payload?.lat !== 'number' ||
      typeof payload?.lng !== 'number'
    ) {
      return;
    }

    const db = loadDb();
    const order = db.orders.find((o) => o.id === payload.orderId);
    if (!order || order.agentId !== user.userId || order.status !== 'ASSIGNED') return;

    order.currentLocation = {
      lat: payload.lat,
      lng: payload.lng,
      updatedAt: new Date().toISOString(),
    };
    saveDb(db);

    io.to(`order:${order.id}`).emit('order:location', {
      orderId: order.id,
      ...order.currentLocation,
    });
  });
});

// Push moving location every 3 seconds for ASSIGNED orders
setInterval(() => {
  const db = loadDb();
  let changed = false;

  for (const order of db.orders) {
    if (order.status !== 'ASSIGNED') continue;

    const dLat = order.destinationLocation.lat - order.currentLocation.lat;
    const dLng = order.destinationLocation.lng - order.currentLocation.lng;
    const dist = Math.hypot(dLat, dLng);

    let nextLat = order.currentLocation.lat;
    let nextLng = order.currentLocation.lng;

    if (dist > 0.0005) {
      const step = 0.12;
      nextLat += dLat * step;
      nextLng += dLng * step;
    } else {
      // Slight oscillation around destination if already near
      nextLat += (Math.random() - 0.5) * 0.0003;
      nextLng += (Math.random() - 0.5) * 0.0003;
    }

    order.currentLocation = {
      lat: Number(nextLat.toFixed(6)),
      lng: Number(nextLng.toFixed(6)),
      updatedAt: new Date().toISOString(),
    };
    changed = true;

    io.to(`order:${order.id}`).emit('order:location', {
      orderId: order.id,
      ...order.currentLocation,
    });
  }

  if (changed) {
    saveDb(db);
  }
}, 3000);

httpServer.listen(PORT, () => {
  console.log(`Shramii mock server running on http://localhost:${PORT}`);
});
