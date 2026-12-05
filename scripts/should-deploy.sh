#!/bin/bash

# 1. Handle Vercel first deployment (no previous SHA)
if [ -n "$VERCEL" ] && [ -z "$VERCEL_GIT_PREVIOUS_SHA" ]; then
  echo "Vercel: First deployment or manual build detected. Proceeding with build."
  exit 1
fi

# 2. Standard [skip ci] check for subsequent commits
COMMIT_MSG=$(git log -1 --pretty=%B)
if [[ "$COMMIT_MSG" == *"[skip ci]"* ]]; then
  echo "Detected [skip ci] in commit message. Skipping build."
  exit 0
else
  echo "Proceeding with build."
  exit 1
fi
