# Concept Questions

1. **Authentication vs. Authorization:** Authentication verifies *who* a user is (e.g., `/api/auth/login` checking email + BCrypt password hash and issuing a JWT). Authorization verifies *what* an authenticated user is allowed to do (e.g., `requireRole('ADMIN')` on `/api/orders/:id/assign` returning `403`, and `ProtectedRoute` redirecting wrong roles on the frontend).
2. **How JWT works & storage:** A JWT has a header, payload (user ID, role, expiry), and cryptographic signature. On the frontend, we store it in `sessionStorage` + in-memory Zustand state. `localStorage` persists across sessions (higher XSS window), whereas `HttpOnly` cookies prevent JS access (XSS-safe) but require CSRF protection.
3. **WebSocket vs. REST polling:** WebSockets keep a single persistent full-duplex connection open so the server can push GPS coordinates every 3 seconds with minimal overhead, whereas REST polling repeatedly opens HTTP connections and sends full headers even when nothing changed.
4. **SQL vs. MongoDB vs. SQLite:** Users, orders, and payments have strict relational schemas and ACID transaction needs, so they belong in SQL. High-frequency location pings are append-heavy time-series documents suited for MongoDB (with a TTL index). SQLite is ideal for lightweight local dev, embedded apps, or isolated test suites.
5. **Preventing fake payments:** Never trust a payment status sent from the browser. The backend must verify the payment gateway's cryptographic signature (e.g., Razorpay HMAC-SHA256 signature or Stripe webhook) using a server-side secret before marking the order `PAID`.
6. **Three security risks & mitigations:**
   - *Broken Access Control:* Mitigated via `requireRole()` middleware on every API route and `ProtectedRoute` on the frontend.
   - *XSS:* Mitigated by React's automatic JSX escaping and avoiding `dangerouslySetInnerHTML`.
   - *Secret Exposure:* Mitigated by keeping `JWT_SECRET` and keys in `.env` (gitignored) and committing `.env.example`.
7. **Microservice vs. Monolith:** A microservice is an independently deployable service scoped to one domain (e.g., Auth vs. Order/Tracking). Advantage: independent scaling and fault isolation. Disadvantage: network latency, distributed tracing, and deployment complexity compared to a monolith.
8. **Three AWS services for Shramii:**
   - *ECS (or EC2):* Runs the containerized Spring Boot / Node services.
   - *RDS (PostgreSQL):* Managed relational database for users, orders, and payments.
   - *Secrets Manager:* Securely stores JWT secrets, DB credentials, and Razorpay/Stripe keys.
9. **Unit test vs. Integration test:** A unit test verifies a single component or function in isolation with mocked dependencies (e.g., `LoginPage.test.tsx` testing Zod form validation). An integration test verifies multiple layers working together (e.g., `login-create-order.spec.ts` testing login → API → dashboard rendering).
10. **Unnecessary React re-renders:** Updating animated GPS coordinates in parent React state re-renders the entire map container and polylines at 60fps. We memoized `AgentMarker` with `React.memo`, memoized `mapCenter`, and updated the Leaflet marker position directly via `markerRef.current.setLatLng()` inside `requestAnimationFrame` so zero React re-renders happen during marker movement.
11. **AI-generated code optimization:** Initial AI-generated map code stored `displayPos` in parent React state (causing 60fps map re-renders) and created unauthenticated `io()` sockets without room cleanup. We moved animation to a Leaflet marker ref, centralized authenticated Socket.IO connections in `createAuthenticatedSocket()`, and added `socket.emit('leave:order', orderId)` + `socket.disconnect()` on unmount.
