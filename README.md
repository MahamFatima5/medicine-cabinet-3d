# Medicine Label Helper

Upload a photo of a medicine label. The app reads the printed text, explains it in plain English or Urdu, checks the expiry date, and places each medicine in a 3D medicine cabinet. Expired and expiring medicines are marked on their bottles.

## How it works

1. A vision model (Qwen 3.8 27B on Groq) reads the printed text from the photo.
2. A text model (GPT-OSS 120B on Groq) explains the printed instructions in the selected language.
3. Simple date rules mark each medicine as Safe, Soon, or Expired.

## Safety rules

- The app explains only what is printed on the label and never suggests a dose.
- Blurry labels are refused, so unclear medicine names or dates are never saved.
- Every result shows a reminder to confirm with a pharmacist or doctor.

## Setup

The Groq key is stored as a secret in Cloudflare Pages (`GROQ_API_KEY`). It is never placed in the code.

## Built with

Three.js, Groq, Cloudflare Pages.

## AI tools and contribution

Claude (AI assistant) helped write parts of the code. I chose the problem, set the safety rules, tested the app with real and deliberately blurry labels, and built the interface and features.

## Licence

MIT
