#!/bin/sh
# Draws all of it, two at a time: ./run.sh <popups.json> <where to>
cd "$(dirname "$0")" || exit 1
one() { while node run.mjs "$1" "$2" "$3"; [ $? -eq 3 ]; do :; done; }
one "$1" "$2" 0/2 & one "$1" "$2" 1/2 &
wait
