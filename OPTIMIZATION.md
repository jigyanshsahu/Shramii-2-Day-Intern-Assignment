# Frontend Optimizations (`OPTIMIZATION.md`)

## Implemented Optimizations

1. **Route-Level Code Splitting (`React.lazy` + `Suspense`):**
   - Each dashboard (`AdminDashboard`, `AgentDashboard`, `CustomerDashboard`) and auth page is lazy-loaded in `client/src/App.tsx`, keeping the initial bundle small (`AdminDashboard` ~5.3 kB, `AgentDashboard` ~3.5 kB).
2. **Zero-Re-render Marker Glide (`React.memo` + Leaflet Ref Animation):**
   - In `client/src/components/LiveTrackingMap.tsx`, `AgentMarker`, `MapOverlayHeader`, and `RiderFooterCard` are wrapped in `React.memo`, `mapCenter`/`destPos` are memoized with `useMemo`, and the 60fps `requestAnimationFrame` marker interpolation updates the Leaflet `L.Marker` directly via `markerRef.current.setLatLng(...)` instead of calling React `setState` every frame.
3. **Memoized Order Cards & Debounced Search (`useDebounce`):**
   - `CustomerDashboard.tsx` memoizes `OrderCard` with `React.memo` and derives `selectedOrder` via `useMemo` from `selectedOrderId`.
   - `AdminDashboard.tsx` debounces the order search input by 300ms (`client/src/hooks/useDebounce.ts`) and memoizes the filtered list with `useMemo`.
4. **WebSocket & Timer Cleanup:**
   - `LiveTrackingMap.tsx`, `useOrderStatusSync.ts`, and `AgentDashboard.tsx` explicitly call `socket.disconnect()` and `window.clearInterval()` / `cancelAnimationFrame()` on unmount to prevent memory leaks.

## Before / After Measurement

- **Map Animation Re-renders (React DevTools Profiler):**
  - *Before:* Updating `displayPos` state inside `requestAnimationFrame` caused `LiveTrackingMap`, `MapContainer`, `Polyline`, and `Marker` to re-render ~156 times per 2.6s animation (~60fps × 2.6s) on every 3s GPS tick.
  - *After:* Moving interpolation into `AgentMarker` with `markerRef.current.setLatLng()` eliminated all animation-frame React re-renders (0 frame re-renders; only 1 location update every 3 seconds).
