from pathlib import Path
import json
import sys

import joblib
import pandas as pd

BASE_DIR = Path('file').resolve().parent
MODEL_PATH = Path(__file__).resolve().parent / "attendance_risk_model.joblib"
model = joblib.load(MODEL_PATH)

def main():
    if len(sys.argv) != 3:
        print(json.dumps({
            "error": "Expected attendance percentage and classes missed."
        }))
        sys.exit(1)


try:
    attendance_percentage = float(sys.argv[1])
    classes_missed = int(sys.argv[2])

    if not 0 <= attendance_percentage <= 100 or classes_missed < 0:
        raise ValueError("Input values are outside the allowed range.")

    saved = joblib.load(MODEL_PATH)
    model = saved["model"]

    features = pd.DataFrame([{
        "attendance_percentage": attendance_percentage,
        "classes_missed": classes_missed
    }])

    prediction = model.predict(features)[0]

    probabilities = model.predict_proba(features)[0]
    classifier = model.named_steps["classifier"]

    confidence = float(
        max(probabilities)
    ) * 100

    print(json.dumps({
        "prediction": str(prediction),
        "confidence": round(confidence, 2),
        "model_type": "Random Forest",
        "training_data_type": saved.get(
            "training_data_type", "UNKNOWN"
        )
    }))

except Exception as error:
    print(json.dumps({"error": str(error)}))
    sys.exit(1)

if __name__ == "__main__":
    main()
