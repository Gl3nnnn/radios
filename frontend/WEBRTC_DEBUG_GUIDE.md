# WebRTC Private Call Audio Debug Guide

## Quick Test Steps

### 1. Start the Dev Server
```bash
npm run dev:https
```

### 2. Open Browser Console
- Press `F12` or `Ctrl+Shift+I`
- Go to the **Console** tab
- Keep it visible while testing

### 3. Test Sequence

#### Test Broadcast First (Should Work)
1. Login as "Teacher Room"
2. Open a second browser window/tab with "Room 1"
3. In Teacher Room, click "Start Broadcast"
4. Check console logs in Room 1 for:
   - ✅ `🔌 [WebRTC] Creating peer connection to Teacher Room`
   - ✅ `🎤 [Teacher Room] Adding X local track(s)`
   - ✅ `🔊 [Teacher Room] Remote track received`
   - ✅ `✅ [Teacher Room] Remote stream set`
5. You should hear audio from teacher

#### Test Private Call (Currently Broken)
1. Login as "Room 1" in one browser
2. Login as "Room 2" in another browser
3. In Room 1, select "Room 2" and click call
4. In Room 2, accept the call
5. Check console logs for the ENTIRE flow:

**CRITICAL LOG SEQUENCE - Watch for these:**

**When Room 1 calls:**
```
📞 [Call] Starting call to Room 2. Local stream ready with X tracks
📞 [Call] Creating peer connection for accepted call to Room 2
📝 [Room 2] Creating offer for private call...
✅ [Room 2] Offer created
🔗 [Room 2] Setting local description (offer)
✅ [Room 2] Local description set
📤 [Room 2] Sending offer...
🌐 [WebRTC] Sending webrtc-offer to Room 2
```

**When Room 2 receives offer:**
```
📨 [WebRTC] Received offer from Room 1 (context: private)
🔌 [WebRTC] Creating peer connection to Room 1
🎤 [Room 1] Adding X local track(s) to peer connection
✅ [Room 1] Track 0 added (audio): enabled=true, readyState=live
📝 [Room 1] Creating answer...
✅ [Room 1] Answer created
🔗 [Room 1] Setting local description (answer)
✅ [Room 1] Local description set
📤 [Room 1] Sending answer back...
```

**For Audio to Work:**
```
🧊 [Room 2] ICE candidate: stun:... (multiple)
🔊 [Room 1] Remote track received: audio
❄️ [Room 1] ICE connection state: connected
🔊 [Room 2] Remote track received: audio
❄️ [Room 2] ICE connection state: connected
```

## What to Look For

### ❌ PROBLEM SIGNS:

1. **Missing "Adding X local track(s)" log**
   - Local stream is NULL when peer connection created
   - Fix: Wait for audio to initialize before calling

2. **Missing "Remote track received" log**
   - ontrack never fires = offer/answer failed
   - Check ICE connection state logs

3. **ICE connection state: failed**
   - NAT/firewall issue
   - STUN server can't be reached

4. **"Local microphone stream is not ready yet" notification**
   - Audio initialization incomplete
   - Try calling after a 2-3 second delay

5. **"No peer connection found for" errors**
   - Payload structure mismatch from backend
   - Call-accepted not triggering peer connection creation

### ✅ SUCCESS SIGNS:
- Both sides log "Remote track received: audio"
- Both sides reach "ICE connection state: connected"
- Both sides see remote stream in remoteStreams state
- Audio elements attach srcObject without errors

## Key Breakpoints in Flow

The logging shows these critical points:

1. **Audio Initialization**: Logs starting with "🎵"
2. **Peer Connection Creation**: Logs starting with "🔌"
3. **Track Addition**: Logs starting with "🎤"
4. **Signaling**: Logs starting with "📨", "📤"
5. **ICE**: Logs starting with "🧊", "❄️"
6. **Remote Stream**: Logs starting with "🔊"

## Common Issues

### Issue: Local stream is NULL
**Symptom**: Log shows "Local microphone stream is not ready yet"
**Cause**: Audio didn't finish initializing
**Fix**: Add delay before calling, or ensure audio init completes first

### Issue: Offer never sent
**Symptom**: Call accepted but no "Creating offer" log
**Cause**: `payload.from === station && pendingTarget === payload.to` condition false
**Fix**: Check call-accepted payload structure from backend

### Issue: Remote tracks never arrive
**Symptom**: No "Remote track received" log
**Cause**: Offer/answer exchange failed, or ICE connection failed
**Fix**: Check ICE connection state logs for "failed" status

### Issue: Audio element won't play
**Symptom**: "Remote track received" but no audio
**Cause**: Remote stream not properly attached, or muted
**Fix**: Check browser console for audio element errors

## Export Logs for Analysis

Copy entire console and paste to analyze offline:
```
// In console:
// Right-click > Save as... or use:
// Copy console output and save to file
```

## Next: Run This Test Now

1. Start the server
2. Open two browser windows
3. Login as different stations
4. Try a private call
5. Check the console logs above
6. **Reply with the console output** from when one station calls another
7. I'll analyze the logs and identify the exact issue
