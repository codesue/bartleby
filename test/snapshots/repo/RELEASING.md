# Releasing

How to release a new version of Bartleby.

## List what changed

List what changed since the last version under Unreleased in `CHANGELOG.md`.

Write one line for each change people will notice, and fold small fixes into the change they belong to. You can start with a sentence or two that sum up the release. The release notes keep the whole section, and drafts about the release start with that summary.

## Optional: Test a release candidate

Set a candidate's version and write its release notes:

```sh
bartleby release 0.1.0-rc.0
```

Replace `0.1.0-rc.0` with the candidate's version. `bartleby release` leaves what's under Unreleased where it is, and says in the release notes that this is a candidate. Run the commands it prints.

To try the npm package, pack it into a new folder next to the project and install it there, so the version you use day to day stays as it is:

```sh
mkdir -p ../candidate-npm
npm pack --pack-destination ../candidate-npm
cd ../candidate-npm
npm init -y
npm install ./*.tgz
```

`npm init -y` gives the folder its own `package.json`, so npm installs the candidate there and not in a project above it. Try the candidate, such as with `npx`, then delete the folder.

To try the Python package, build it in a new virtual environment next to the project and install it there:

```sh
python -m venv ../candidate-pypi
../candidate-pypi/bin/pip install build
../candidate-pypi/bin/python -m build --wheel --outdir ../candidate-pypi/dist
../candidate-pypi/bin/pip install ../candidate-pypi/dist/*.whl
```

Try the candidate with `../candidate-pypi/bin/python`, then delete the folder.

## Set the version

```sh
bartleby release
```

`bartleby release` asks for the version, sets the version in the version files, moves what's under Unreleased under the new version, and writes the release notes to `.bartleby/drafts/`.

## Commit, tag, and publish

Check the release notes, then run the commands `bartleby release` printed: commit, tag, push, create the GitHub release, and publish. Bartleby doesn't run them for you. If a workflow in `.github/workflows/` publishes the release, `bartleby release` says so, and also prints the commands to publish by hand, for when the workflow can't.

## Set the next dev version

```sh
bartleby release
```

Choose the dev version it offers first, such as 0.2.0-dev.0, so the version files don't show the next changes as part of the release. Run the commands it prints.

## Optional: Announce the release

Draft a microblog post and a newsletter:

```sh
bartleby draft microblog release --release-version VERSION
bartleby draft newsletter release --release-version VERSION
```

For a blog post, such as a launch post:

```sh
bartleby draft post release --release-version VERSION
```

Replace `VERSION` with the version you released, such as `0.1.0`. Finish the drafts, then post and send them yourself.
