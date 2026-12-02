Concept Questions

Authentication vs. Authorization: Authentication checks who the user is. For example, the /api/auth/login endpoint verifies email and a BCrypt password hash, then issues a JWT. Authorization checks what the authenticated user is allowed to do. For example, requireRole('ADMIN') on /api/orders/:id/assign returns 403 if the role is wrong. On the frontend, ProtectedRoute redirects users with roles.

How JWT works & storage: A JWT has three parts: header, payload and signature. The payload holds user ID, role and expiry time. On the frontend, we store the JWT in sessionStorage and in-memory Zustand state. LocalStorage stays across sessions,. Its risky because its vulnerable to XSS. HttpOnly cookies are safer because JavaScript cannot access them,. They need CSRF protection.

WebSocket vs. REST polling: WebSockets open a persistent connection that allows the server to push data to the client. This is efficient for sending GPS coordinates every 3 seconds with overhead. REST polling opens a HTTP connection each time and sends full headers, even when no data has changed, which is inefficient.

SQL vs. MongoDB vs. SQLite: Users orders and payments need relationships and ACID transactions, so they belong in SQL. High-frequency location pings are append- time-series data, so MongoDB is better (with a TTL index). SQLite is great for development, embedded apps or isolated test environments.

Preventing payments: Never trust payment status sent from the browser. The backend must verify the payment gateways signature. For example, Razorpay uses HMAC-SHA256 and Stripe uses webhooks. Both require a server-side secret to confirm the payment status before marking the order as PAID.

Three security. Mitigations:

1. Broken Access Control: We use middleware on every API route and ProtectedRoute on the frontend to block unauthorized access.

2. XSS: React automatically escapes JSX, so we avoid functions like dangerouslySetInnerHTML.

3. Exposure: We keep JWT_SECRET and other keys in.env files, which are gitignored. We commit.env.example to guide setup without exposing secrets.

Microservice vs. Monolith: A microservice is a service focused on one domain, like Auth or Order/Tracking. The advantage is scaling and fault isolation. The disadvantage is network latency, the need for distributed tracing and more complex deployment compared to a monolith.

Three AWS services for Shramii:

1. ECS (or EC2): Runs containerized Spring Boot and Node services.

2. RDS (PostgreSQL): Manages the database for users orders and payments.

3. Secrets Manager: Stores sensitive data like JWT secrets, database credentials and Razorpay/Stripe keys securely.

Unit test vs. Integration test: A unit test checks one function or component in isolation with dependencies. For example, LoginPage.test.tsx tests Zod form validation. An integration test checks layers working together. For example, login-create-order.spec.ts tests login → API → dashboard rendering.

Unnecessary React re-renders: Updating animated GPS coordinates in parent React state causes the entire map container and polylines to re-render at 60fps. To fix this, we memoized AgentMarker with React.memo, memoized mapCenter. Updated the Leaflet marker position directly using markerRef.current.setLatLng() inside requestAnimationFrame. This ensures zero React re-renders during marker movement.

AI-generated code optimization: The initial AI-generated map code stored displayPos in parent React state, causing 60fps re-renders. It also created io() sockets without cleanup. We improved it by moving animation to a Leaflet marker ref, centralizing authenticated Socket.IO connections in createAuthenticatedSocket(). Adding socket.emit('leave:order' orderId) and socket.disconnect() on unmount. This reduces performance issues. Ensures proper cleanup.