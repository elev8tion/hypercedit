#!/bin/bash
# Set up Python venv with OpenAI Whisper for local transcription
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
VENV_DIR="$PROJECT_DIR/.venv"

echo "Setting up Whisper transcription environment..."

if [ ! -d "$VENV_DIR" ]; then
  echo "Creating Python venv at $VENV_DIR..."
  python3 -m venv "$VENV_DIR"
else
  echo "Venv already exists at $VENV_DIR"
fi

echo "Installing dependencies..."
"$VENV_DIR/bin/pip" install --upgrade pip
"$VENV_DIR/bin/pip" install openai-whisper

echo ""
echo "Done! Whisper is ready. The FFmpeg server will use $VENV_DIR/bin/python3 automatically."
echo "Test it with: $VENV_DIR/bin/python3 scripts/whisper-transcribe.py <audio_file>"
