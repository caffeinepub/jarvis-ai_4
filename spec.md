# Jarvis AI

## Current State
New project. No existing code.

## Requested Changes (Diff)

### Add
- Voice-activated AI assistant interface called "Jarvis"
- Microphone button labeled "🎤 Activate Jarvis" (blue/neon blue background)
- Status label showing "Jarvis Offline" / "Jarvis Listening..." / active state (cyan text)
- Speech recognition via Web Speech API (browser SpeechRecognition)
- Text-to-speech via Web Speech Synthesis API
- Clock/time display showing current time
- Voice command handling:
  - "youtube" → open YouTube in new tab, speak "Opening YouTube"
  - "instagram" → open Instagram in new tab, speak "Opening Instagram"
  - "torch on" → attempt to toggle device flashlight via getUserMedia torch constraint, speak "Turning on flashlight"
  - "time" → speak "The time is " + current formatted time
  - Unrecognized command → speak "Command not recognized"
- Transcript display showing recognized speech text
- Dark/black screen background, cyan text, neon blue accent

### Modify
- None

### Remove
- None

## Implementation Plan
1. Backend: minimal Motoko backend (log commands or store history optionally)
2. Frontend:
   - Black background, cyan text, neon blue button
   - Animated "Jarvis" header/logo feel
   - Status label toggling between Offline / Listening / Active
   - Activate button triggers SpeechRecognition
   - On result: update label, process commands, speak responses
   - Clock component showing live time
   - Command history list
