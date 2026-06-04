# TODO - Communication Training Simulator UI Rebuild (Maritime Grade)

## Phase 1 — Architecture (approved)
- [ ] Create new single-source-of-truth UI component: `frontend/src/components/CommsConsole.jsx`
- [ ] Refactor `TeacherConsole.jsx` and `RoomConsole.jsx` to remove duplicated layout logic (pass props / delegate)
- [ ] Update `App.jsx` to render `CommsConsole` for both roles

## Phase 2 — State + Real-time behavior
- [ ] Update `useAppState.js` to support: incoming calls queue + call start timestamp
- [ ] Update `App.jsx` socket listeners to append to queue and manage timers
- [ ] Ensure broadcast and emergency override everything visually + logically

## Phase 3 — Dense Maritime UI styling
- [ ] Rewrite/add CSS in `frontend/src/styles.css` for compact 1920x1080 grid dashboard
- [ ] Ensure: no scrolling anywhere, strict CSS Grid, 85–90% utilization
- [ ] Implement strict left 2x3 room tiles (status + icon indicator + activity dot)
- [ ] Implement center panel: active call window + incoming queue + broadcast status + waveform + call timer + accept/decline/end
- [ ] Implement right panel: compact vertical controls + emergency red button
- [ ] Implement bottom status strip: network/mic/speaker/active users/health/recording

## Phase 4 — Voice waveform
- [ ] Redesign `frontend/src/components/VoiceLevelMeter.jsx` into a compact waveform (canvas)

## Phase 5 — Verify
- [ ] Run frontend and confirm 1920x1080 no-scroll
- [ ] Validate incoming call queue modal/stack behavior
- [ ] Validate broadcast + emergency override
- [ ] Validate call timer sync

## Phase 6 — Deliverables
- [ ] Final wireframe (text)
- [ ] Screenshot comparison (before/after) — manual capture guidance
- [ ] List of removed unused UI components

