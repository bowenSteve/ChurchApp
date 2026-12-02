import os
import tempfile

# Point the app at a throwaway data dir *before* it's imported, so tests never
# touch a real church.db.
os.environ["CHURCH_DATA_DIR"] = tempfile.mkdtemp(prefix="church-test-")
