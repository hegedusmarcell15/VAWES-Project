# Releasing VAWES 2.0

The MacBook runs the live API (`api.vawes.app`). GitHub publishes the website by itself on every push to `release`.

```text
1. Test on the MacBook  ->  2. Update the API  ->  3. Publish the website
   (separate test stack)       (1.7 site still works)   (push to release)
```

**The API goes first.** The 1.7 website works with the 2.0 API, but the 2.0 website needs the 2.0 API.

Run everything below on the MacBook, in the project folder.

## 0. Look first (changes nothing)

```bash
git status
git branch --show-current
docker compose -f backend/docker-compose.yml ps
```

`git status` must say "nothing to commit". Both `mysql` and `api` must be running.

## 1. Test

Get the 2.0 code. Building it does not touch the live API:

```bash
git fetch origin
git checkout feat/profile-cleanup
```

Run the server tests (no .NET install needed, Docker brings its own):

```bash
docker run --rm -v "$PWD":/src -w /src mcr.microsoft.com/dotnet/sdk:10.0 dotnet test backend/Vawes.Tests/Vawes.Tests.csproj
```

Start the test stack. It has its own database, with no users copied into it:

```bash
bash backend/test-stack.sh up
```

Check that the database update worked. No line may say "Schema upgrade failed":

```bash
docker compose -f backend/docker-compose.test.yml logs api | grep "Schema upgrade"
```

Open the app against it at http://localhost:5174 :

```bash
npm ci
npm run dev:test
```

Sign up with a test account (the code is in `bash backend/test-stack.sh logs`) and try:

- [ ] Play a song for more than 30 seconds, then open Wrapped from the profile
- [ ] Clear the history: Home is empty, Wrapped still counts
- [ ] Change a playlist, open its history and restore it
- [ ] Block a song, reload: it is still blocked
- [ ] Open the app in a second browser and send the song to it
- [ ] Remix a song and listen to it

## 2. Update the live API

Bring the tested code into `release` on the MacBook only, without pushing it yet, and deploy:

```bash
git checkout release
git merge --ff-only origin/feat/profile-cleanup
bash backend/deploy.sh
```

The script copies the database to `backups/`, updates it, keeps the old API as `vawes-api:previous`,
starts the new one and checks that it answers. If something is wrong it stops and says why.

Then look at https://vawes.app : the 1.7 site must still sign in and play.

## 3. Publish the website

```bash
git push origin release
git tag v2.0.0
git push origin v2.0.0
```

GitHub runs all tests again and publishes only if they pass. Afterwards bring `dev` up to date:

```bash
git push origin release:dev
```

## Going back

**API:** the 1.7 API works with the updated database, so nothing has to be restored.

```bash
docker tag vawes-api:previous "$(docker compose -f backend/docker-compose.yml config --images | grep api)"
docker compose -f backend/docker-compose.yml up -d --no-build api
```

While 1.7 runs, history that people cleared in 2.0 is visible to them again.

**Website:** undo everything after 1.7.0 (commit `19acb3c`) with a new commit on `release`, never with a force push:

```bash
git revert --no-commit 19acb3c..HEAD
git commit -m "revert: back to VAWES 1.7.0"
git push origin release
```

Use the copy in `backups/` only if data is really damaged: restoring it loses everything saved since.
