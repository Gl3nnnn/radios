# Private Call Audio Fix - Quick Test Guide

## Start the System

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend  
cd frontend
npm run dev:https
```

You should see:
- Backend: "Backend running on http://localhost:4000"
- Frontend: "VITE v5.x.x  ready in X ms" + local server URL

## Browser Setup

1. Open Chrome/Edge Developer Tools: **F12**
2. Go to **Console** tab
3. Open **2 browser windows** (or tabs)
4. Both should point to `https://localhost:5173`

## Test 1: Private Call Audio

### Setup
- Window 1: Login as "Room 1"
- Window 2: Login as "Room 2"

### Test
1. Room 1: Select "Room 2" from dropdown
2. Room 1: Click the call button (or select and click call)
3. Room 2: Click "Accept" button
4. **Wait 5 seconds** - speak into microphone
5. Listen for audio from the other station

### Expected Results
✅ Room 2 receives "Incoming Call from Room 1" notification
✅ Room 2 can Accept/Reject
✅ Both show "In Call" status
✅ Audio plays from both speakers
✅ Call remains active (doesn't drop)
✅ Console shows successful logs

### Success Logs (look for these in console):
```
🔌 [WebRTC] Creating peer connection to Room 2
🎤 [Room 2] Adding 1 local track(s) to peer connection
✅ [Room 2] Track 0 added (audio): enabled=true
🔊 [Room 1] Remote track received: audio
📞 [Call] ACCEPTED - Station: Room 1, From: Room 1, To: Room 2
```

## Test 2: Reverse Direction

### Setup
- Keep Window 1 as "Room 1"
- Keep Window 2 as "Room 2"

### Test
1. End previous call if still active
2. Room 2: Select "Room 1" from dropdown
3. Room 2: Click call button
4. Room 1: Accept
5. Speak - verify audio flows reverse direction

### Expected
✅ Room 1 receives incoming call from Room 2
✅ Both hear each other
✅ Call remains active

## Test 3: Broadcast Ends Call

### Setup
- Get Room 1 ↔ Room 2 in active call (Test 1)
- Login as "Teacher Room" in third browser window

### Test
1. In Teacher window: Click "Start Broadcast"
2. Look at Room 1 and Room 2 windows

### Expected
✅ Both rooms get notification "Broadcast ended" or "Call ended"
✅ Status changes from "In Call" to other state
✅ Logs show: "[BROADCAST] Ending active call between..."

## Test 4: Manual Call End

### Setup
- Room 1 ↔ Room 2 in active call (Test 1)

### Test
1. Room 1: Click "End Call" button
2. Both windows should update

### Expected
✅ Both show "Call ended"
✅ Logs show who ended the call
✅ Connections properly closed

## Test 5: Call Rejection

### Setup
- Two logged-in rooms

### Test
1. Room 1: Call Room 2
2. Room 2: Click "Reject" button

### Expected  
✅ Room 1 sees "Call rejected"
✅ Room 2 clears the incoming call dialog
✅ Status returns to "Available"

## Test 6: Call Timeout (30 seconds)

### Setup
- Two logged-in rooms

### Test
1. Room 1: Call Room 2
2. **Do NOT accept** - wait 30 seconds
3. Watch what happens

### Expected
✅ After ~30 seconds, Room 1 sees "Call not answered"
✅ Room 2 stops ringing
✅ Both return to "Available" status

## Test 7: Multiple Consecutive Calls

### Setup
- Room 1 and Room 2 logged in

### Test
1. **Call 1**: Room 1 → Room 2, talk, end call
2. **Call 2**: Room 2 → Room 1, talk, end call
3. **Call 3**: Room 1 → Room 2, talk, end call

### Expected
✅ Each call works identically
✅ No degradation after multiple calls
✅ No connection reuse issues

## Test 8: Teacher to Student

### Setup
- Teacher, Room 1, Room 2 all logged in

### Test
1. Teacher: Select Room 1, click call
2. Room 1: Accept
3. Verify audio works

### Expected
✅ Teacher → Room 1 call works same as Room ↔ Room

## Troubleshooting

### Issue: "Call rejected" immediately
**Check**: 
- Is the target station actually connected?
- Look for error logs in console

### Issue: "In Call" but no audio
**Check**:
- Console logs for "Remote track received"
- If no remote track: look for ICE failures
- Check browser microphone permissions

### Issue: Call auto-ends after few seconds
**Check**:
- Look for "Broadcast Started" logs
- Check if Teacher started broadcast
- Look for "Connection state: failed"

### Issue: "Microphone access denied"
**Fix**:
- Check browser permissions for localhost
- Try HTTPS tab (should be default with npm run dev:https)
- Restart browser

## Console Log Quick Reference

| Log | Meaning | Status |
|-----|---------|--------|
| 🔌 Creating peer connection | PC being created | ✅ Good |
| ✅ Track X added | Audio track added | ✅ Good |
| 🔊 Remote track received | Receiving audio | ✅ Good |
| ❌ Connection FAILED | WebRTC failed | ⚠️ Problem |
| ❄️ ICE failed | Connection negotiation failed | ⚠️ Problem |
| 📞 ACCEPTED | Call accepted | ✅ Good |
| ❌ ENDED | Call ended | ℹ️ Info |
| 📻 STARTED by Teacher | Broadcast started | ℹ️ Info (ends calls) |

## Audio Quality Expectations

### Good Audio
- Clear voice
- Minimal lag (< 1 second)
- No dropouts

### Poor Audio Signs
- Robotic/distorted
- Long delays
- Repeated dropouts

If poor, check:
- CPU usage
- Network latency (browser devtools → Network)
- Microphone input levels

## Expected Call Duration

✅ **Should last indefinitely** until:
- User clicks "End Call"
- Broadcast/Emergency starts
- Network connection fails
- One side explicitly disconnects

❌ **Should NOT end because of**:
- 5 seconds elapsed
- 10 seconds elapsed
- No specific activity
- Random timeout

## Final Verification Checklist

- [ ] Room ↔ Room call works
- [ ] Audio flows both directions
- [ ] Call lasts 2+ minutes without dropping
- [ ] Broadcast can interrupt calls
- [ ] Manual end works
- [ ] Console shows proper logs
- [ ] Server shows proper logs
- [ ] Receiver hears caller clearly
- [ ] Caller hears receiver clearly
- [ ] Multiple calls work sequentially

If all above pass ✅, the fix is working correctly!
