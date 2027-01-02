# litmus-share: setup (about 5 minutes)

1. Cloudflare dashboard, **Workers & Pages**, create a Worker from "Hello World". Name it `litmus-share` and deploy.
2. **Edit code**: delete everything, paste all of `litmus-share.js`, deploy.
3. **Storage & Databases**, **KV**: create a namespace called `LITMUS`.
4. Back on the Worker, **Bindings** (or Settings, Bindings): add a KV namespace binding with variable name `LITMUS_KV`, pointing to `LITMUS`. Deploy.
5. Open the Worker's address. It should say `"service":"litmus-share"`.
6. Put that address in `SHARE_URL` at the top of `js/kyf-litmus-share.js`, then release.
