from app.analysis.framework_analyzer import FrameworkAnalyzer
from app.parsers.symbol_types import ASTImport, FileAST


def test_detects_manifest_and_import_evidence_without_counting_mentions(tmp_path):
    frontend = tmp_path / "frontend"
    frontend.mkdir()
    (frontend / "package.json").write_text('{"dependencies":{"react":"^19.0.0"}}')
    backend = tmp_path / "backend"
    backend.mkdir()
    (backend / "requirements.txt").write_text("fastapi>=0.115.0\n# Flask is not required\n")
    ui_path = frontend / "App.tsx"
    server_path = backend / "app.py"
    files = {
        str(ui_path): FileAST(
            file_path=str(ui_path),
            relative_path=r"frontend\App.tsx",
            language="typescript",
            raw_content="// angular express axum::router",
            imports=[ASTImport(file_path=str(ui_path), source_module="react/jsx-runtime")],
        ),
        str(server_path): FileAST(
            file_path=str(server_path),
            relative_path="backend/app.py",
            language="python",
            raw_content='description = "angular and express are alternatives to fastapi"',
            imports=[ASTImport(file_path=str(server_path), source_module="fastapi.routing")],
        ),
    }

    report = FrameworkAnalyzer(str(tmp_path), files).analyze()

    assert set(report.detected_frameworks) == {"React", "FastAPI (Python)"}
    assert report.framework_evidence["React"] == ["frontend/package.json", "frontend/App.tsx"]
    assert report.framework_evidence["FastAPI (Python)"] == ["backend/requirements.txt", "backend/app.py"]


def test_invalid_manifest_does_not_hide_import_evidence(tmp_path):
    (tmp_path / "package.json").write_text("{")
    (tmp_path / "pyproject.toml").write_text('[project]\ndependencies = ["Flask>=3"]\n')
    path = tmp_path / "server.ts"
    report = FrameworkAnalyzer(str(tmp_path), {
        str(path): FileAST(
            file_path=str(path),
            relative_path=path.name,
            language="typescript",
            imports=[
                ASTImport(file_path=str(path), source_module="express"),
                ASTImport(file_path=str(path), source_module="./react", is_relative=True),
            ],
        ),
    }).analyze()

    assert report.detected_frameworks == ["Flask (Python)", "Express (Node.js)"]
    assert report.framework_evidence["Express (Node.js)"] == [path.name]
