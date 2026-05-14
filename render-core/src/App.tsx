import { ClockBoard } from "./clock/ClockBoard";

// v0.1: clock-only mode.
// Future: read ?text= URL param to override clock with custom text mode.
export function App() {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000",
        overflow: "hidden",
      }}
    >
      <ClockBoard />
    </div>
  );
}
