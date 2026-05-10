#!/bin/bash
# Upload a resume PDF to LinkedIn's Easy Apply file picker.
# The LinkedIn Easy Apply dialog must already be open at the "Resume" step.
#
# Usage: ./scripts/linkedin-upload-resume.sh /path/to/resume.pdf

RESUME_PATH="$1"

if [ -z "$RESUME_PATH" ]; then
  echo "Usage: $0 /path/to/resume.pdf"
  exit 1
fi

if [ ! -f "$RESUME_PATH" ]; then
  echo "❌ File not found: $RESUME_PATH"
  exit 1
fi

echo "📎 Uploading resume: $RESUME_PATH"
echo "   Make sure LinkedIn Easy Apply is open at the Resume step."
echo "   The file picker will open and the file will be selected automatically."
echo ""

osascript << ASEOF
set filePath to "$RESUME_PATH"

tell application "System Events"
  tell process "Google Chrome"
    set frontmost to true
    set frontWindow to window 1

    -- Wait up to 10s for the file picker sheet to appear
    repeat 20 times
      if exists sheet 1 of frontWindow then
        set theSheet to sheet 1 of frontWindow
        -- Use Cmd+Shift+G to enter the Go-to-folder path
        keystroke "g" using {command down, shift down}
        delay 0.8
        set the clipboard to filePath
        keystroke "v" using {command down}
        delay 0.4
        keystroke return
        delay 0.5
        keystroke return
        return "✅ File selected: " & filePath
      end if
      delay 0.5
    end repeat
    return "⚠️  Timed out waiting for file picker. Click Upload Resume first."
  end tell
end tell
ASEOF
