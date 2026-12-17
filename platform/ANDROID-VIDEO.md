# Android video studio

- The Android-only screen uses Grok Imagine Video 1.5 through Nyxos. Output is approximately 8 seconds of MP4 per generation, at 480p. The provider does not accept a duration parameter for this model.
- Configure `LUMA_ANDROID_VIDEO_NYXOS_KEY` in Supabase Edge Function Secrets. It must allow submission, status polling and download for this model. Never add it to the app or Git. Use a spending limit.
- Apply the Android-video migration before deploying `luma-android-video`. The start RPC reserves one video credit atomically; the Edge Function only accepts new 8-second requests. Prior jobs are retained and can still be checked in the new app.
- Nyxos contract: `POST /v1/video/generations` with `{model:"grok-imagine-video-1.5", prompt, resolution:"480p"}`, poll `GET /v1/video/generations/{taskId}`, and download from `GET /v1/videos/{taskId}/content`. The Edge Function checks job ownership before streaming the exact task's MP4 and supports range reads. The app never receives the provider key.
- Test one authorized paid generation, then check playback, actual duration, MP4 export and credits before promoting the preview. At the time of this change Nyxos documented $2.40 per 480p render: https://docs.nyxos.shop/docs/video-generation/grok-imagine-video
