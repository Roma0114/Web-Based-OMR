import os
import json
import base64
import subprocess
import shutil
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.responses import JSONResponse

app = FastAPI(title="Makam OMR API")

WORK_DIR = "/app/data/uploads"
os.makedirs(WORK_DIR, exist_ok=True)

def run_cmd(cmd, args, cwd=None):
    try:
        res = subprocess.run([cmd] + args, cwd=cwd, capture_output=True, text=True, check=True)
        return res.returncode, res.stdout, res.stderr
    except subprocess.CalledProcessError as e:
        return e.returncode, e.stdout, e.stderr
    except Exception as e:
        return -1, "", str(e)

@app.post("/digitize")
async def digitize(
    file: UploadFile = File(...),
    engine: str = Form("homr"),
    makam: str = Form(None),
    beats: int = Form(None),
    beatType: int = Form(None)
):
    try:
        # 1. Save uploaded file
        safe_name = file.filename
        file_path = os.path.join(WORK_DIR, safe_name)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # 2. Run HOMR
        base_name = os.path.splitext(file_path)[0]
        code, stdout, stderr = run_cmd("python", ["-m", "homr.main", file_path], cwd="/app")
        
        xml_path = base_name + ".musicxml"
        if not os.path.exists(xml_path):
            return JSONResponse(status_code=422, content={
                "ok": False,
                "engine": engine,
                "measures": 0,
                "notes": 0,
                "error": f"OMR failed. No output found. Error: {stderr[:300]}"
            })
            
        # 3. Makam Postprocess
        out_xml_path = xml_path.replace(".musicxml", "_makam.musicxml")
        post_args = ["-m", "src.makam_postprocess", xml_path, "-o", out_xml_path, "--image", file_path]
        if makam and makam != "undefined":
            post_args.extend(["--makam", makam])
        if beats and beatType:
            post_args.extend(["--beats", str(beats), "--beat-type", str(beatType)])
            
        p_code, p_stdout, p_stderr = run_cmd("python", post_args, cwd="/app")
        
        # 4. Collect results
        final_xml_path = out_xml_path if (p_code == 0 and os.path.exists(out_xml_path)) else xml_path
        with open(final_xml_path, "r", encoding="utf-8") as f:
            musicXml = f.read()
            
        measures = musicXml.count("<measure")
        notes = musicXml.count("<pitch>")
        
        # Read teaser
        teaser_base64 = None
        teaser_path = base_name + "_teaser.png"
        if os.path.exists(teaser_path):
            with open(teaser_path, "rb") as f:
                teaser_base64 = "data:image/png;base64," + base64.b64encode(f.read()).decode()
                
        # Parse metadata
        meta = {}
        if "META_JSON:{" in p_stdout:
            try:
                import re
                match = re.search(r"META_JSON:(\{.*?\})", p_stdout)
                if match:
                    meta = json.loads(match.group(1))
            except:
                pass
                
        return {
            "ok": True,
            "engine": engine,
            "musicXml": musicXml,
            "teaserBase64": teaser_base64,
            "measures": measures,
            "notes": notes,
            "makamApplied": meta.get("makamApplied", False),
            "metadata": meta
        }

    except Exception as e:
        return JSONResponse(status_code=500, content={
            "ok": False,
            "engine": engine,
            "measures": 0,
            "notes": 0,
            "error": str(e)
        })

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
