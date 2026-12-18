# Windows releases and automatic updates

## Signing setup
1. Install Rust stable, Node.js 22+, and the Tauri Windows prerequisites on the build machine.
2. Generate an updater signing key with the Tauri CLI. Keep the private key out of Git.
3. Add GitHub Actions secrets named TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD.
4. Put the matching public key in src-tauri/tauri.conf.json under plugins.updater.pubkey.

## Publishing
Push a tag such as v0.1.0. GitHub Actions will build the Windows NSIS installer and updater artifacts and create a draft GitHub Release. Review and publish the draft after testing.

## Security
Never commit the private signing key, password, Supabase service-role key, or student personal data. Changing the updater public key requires a coordinated app release.

## Current limitations
The dashboard uses demonstration catalogue data and in-memory state. SQLite CRUD, verified textbook imports, lesson player, assessment workflows, local-network QR joining, and optional cloud sync are planned milestones, not yet implemented. Do not deploy this foundation as a finished school product.
