"""Reconnaissance française et multilingue des rushes sur l'ordinateur, par tranches bornées."""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
import onnx_asr
import onnxruntime as ort


def transcrire(modele, fichier, ffmpeg, limite, debut):
    # Charger les bibliothèques CUDA de l'environnement quand elles sont présentes.
    import torch
    gpu = torch.cuda.is_available() and "CUDAExecutionProvider" in ort.get_available_providers()
    options = ort.SessionOptions()
    options.log_severity_level = 3
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    moteur = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", path=modele, quantization="int8",
                                 providers=["CUDAExecutionProvider", "CPUExecutionProvider"] if gpu else ["CPUExecutionProvider"],
                                 sess_options=options)
    args = [ffmpeg, "-nostdin", "-v", "error", "-ss", str(debut), "-i", str(fichier)]
    if limite is not None:
        args += ["-t", str(limite)]
    args += ["-map", "0:a:0", "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"]
    passages = []
    with subprocess.Popen(args, stdout=subprocess.PIPE) as lecture:
        try:
            i = 0
            while True:
                bloc = lecture.stdout.read(16 * 16000 * 4)
                if not bloc:
                    break
                audio = np.frombuffer(bloc, dtype="<f4")
                texte = moteur.recognize(audio, sample_rate=16000).strip()
                passages.append({"de": debut + i, "a": debut + i + len(audio) / 16000, "texte": texte})
                i += 16
        finally:
            lecture.stdout.close()
        if lecture.wait():
            raise RuntimeError("La lecture audio du rush a échoué.")
    return passages


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("modele", type=Path)
    p.add_argument("fichier", type=Path)
    p.add_argument("--ffmpeg", default="ffmpeg")
    p.add_argument("--limite", type=float)
    p.add_argument("--debut", type=float, default=0)
    a = p.parse_args()
    print(json.dumps(transcrire(a.modele, a.fichier, a.ffmpeg, a.limite, a.debut), ensure_ascii=True))
