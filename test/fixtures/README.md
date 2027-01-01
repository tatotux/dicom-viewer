# Public test data

The files here are from the [pydicom test suite](https://github.com/pydicom/pydicom/tree/main/src/pydicom/data/test_files). They are test fixtures and are excluded from the VSIX.

From the project directory, use the following command to download the optional fixtures before running `npm test`.

```sh
for file in CT_small.dcm JPEG2000.dcm SC_rgb_rle_2frame.dcm; do
  curl -fL "https://raw.githubusercontent.com/pydicom/pydicom/main/src/pydicom/data/test_files/$file" \
    -o "test/fixtures/$file"
done
```

## Test the packaged extension

After `npm run package`, run `python3 scripts/check_vsix.py` followed by
`bash scripts/test_package.sh`. The latter downloads the three samples from
a pinned pydicom revision into a temporary directory, verifies their SHA-256
digests and runs the tests against the extracted VSIX. CI performs this
check before uploading the package. No sample files ship in the VSIX.
