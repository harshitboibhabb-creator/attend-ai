from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer


# Paths
BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "attendance_risk_model.joblib"

# DEMONSTRATION DATA ONLY.
# Replace this with properly labelled historical attendance data
# before using the model for real student risk predictions.
data = pd.DataFrame({
    "attendance_percentage": [
        95, 92, 90, 88, 85, 83, 81, 80, 78, 76,
        75, 74, 72, 70, 68, 65, 62, 60, 55, 50,
        98, 94, 89, 84, 79, 77, 73, 69, 64, 58,
        91, 86, 82, 74, 71, 67, 63, 57, 52, 45
    ],
    "classes_missed": [
        1, 2, 2, 3, 4, 4, 5, 5, 6, 7,
        7, 8, 9, 9, 10, 12, 13, 14, 16, 18,
        0, 1, 3, 4, 6, 7, 8, 10, 12, 15,
        2, 3, 5, 8, 9, 11, 13, 16, 17, 20
    ],
    "risk_label": [
        "SAFE", "SAFE", "SAFE", "SAFE", "SAFE",
        "SAFE", "SAFE", "MODERATE RISK", "MODERATE RISK",
        "MODERATE RISK", "MODERATE RISK", "HIGH RISK",
        "HIGH RISK", "HIGH RISK", "HIGH RISK", "HIGH RISK",
        "HIGH RISK", "HIGH RISK", "HIGH RISK", "HIGH RISK",
        "SAFE", "SAFE", "SAFE", "SAFE", "MODERATE RISK",
        "MODERATE RISK", "HIGH RISK", "HIGH RISK", "HIGH RISK",
        "HIGH RISK", "SAFE", "SAFE", "SAFE", "HIGH RISK",
        "HIGH RISK", "HIGH RISK", "HIGH RISK", "HIGH RISK",
        "HIGH RISK", "HIGH RISK"
    ]
})

FEATURES = ["attendance_percentage", "classes_missed"]
TARGET = "risk_label"

X = data[FEATURES]
y = data[TARGET]

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.25,
    random_state=42,
    stratify=y
)

model = Pipeline([
    ("imputer", SimpleImputer(strategy="median")),
    ("classifier", RandomForestClassifier(
        n_estimators=200,
        random_state=42,
        class_weight="balanced"
    ))
])

model.fit(X_train, y_train)

predictions = model.predict(X_test)

print("\n=== AttendAI Random Forest Model ===")
print("Test accuracy:", round(accuracy_score(y_test, predictions) * 100, 2), "%")
print("\nClassification report:")
print(classification_report(y_test, predictions, zero_division=0))

joblib.dump({
    "model": model,
    "features": FEATURES,
    "target": TARGET,
    "training_data_type": "DEMONSTRATION_ONLY"
}, MODEL_PATH)

print("\nModel saved to:", MODEL_PATH)
print("\nIMPORTANT: This is a demonstration model, not validated for real student predictions.")