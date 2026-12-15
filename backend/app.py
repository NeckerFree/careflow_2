import json
import os
import sqlite3
from datetime import date, datetime, timezone
from pathlib import Path

from flask import Flask, g, jsonify, request


BASE_DIR = Path(__file__).resolve().parent
DATABASE = Path(os.getenv("CAREFLOW_DB", BASE_DIR / "careflow.db"))
ALLOWED_STATUSES = {"active", "inactive", "critical"}
ALLOWED_APPOINTMENT_TYPES = {"Consultation", "Follow-up", "Check-up"}

app = Flask(__name__)


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE, timeout=10)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
        g.db.execute("PRAGMA busy_timeout = 5000")
    return g.db


@app.teardown_appcontext
def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    db = get_db()
    db.executescript(
        """
        CREATE TABLE IF NOT EXISTS patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            identification TEXT NOT NULL UNIQUE,
            status TEXT NOT NULL CHECK(status IN ('active', 'inactive', 'critical')),
            version INTEGER NOT NULL DEFAULT 1,
            email TEXT,
            phone TEXT,
            address TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS medical_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_id INTEGER NOT NULL,
            summary TEXT NOT NULL,
            details TEXT NOT NULL,
            FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS appointments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_id INTEGER NOT NULL,
            appointment_date TEXT NOT NULL,
            appointment_time TEXT NOT NULL,
            appointment_type TEXT,
            status TEXT NOT NULL DEFAULT 'scheduled',
            reason TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '',
            optional_information TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY(patient_id) REFERENCES patients(id)
        );

        CREATE TABLE IF NOT EXISTS idempotency_keys (
            key TEXT PRIMARY KEY,
            response_status INTEGER NOT NULL,
            response_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )

    count = db.execute("SELECT COUNT(*) FROM patients").fetchone()[0]
    if count == 0:
        seed_patients = [
            ("Ada", "Lovelace", "P-1001", "active", "ada@example.com", "555-0101", "12 Analytical Way"),
            ("Grace", "Hopper", "P-1002", "critical", "grace@example.com", "555-0102", "42 Compiler Lane"),
            ("Alan", "Turing", "P-1003", "inactive", "alan@example.com", "555-0103", "7 Enigma Road"),
            ("Katherine", "Johnson", "P-1004", "active", "katherine@example.com", "555-0104", "15 Orbital Avenue"),
            ("Dorothy", "Vaughan", "P-1005", "active", "dorothy@example.com", "555-0105", "24 NACA Street"),
        ]
        for index, patient in enumerate(seed_patients):
            first, last, identification, status, email, phone, address = patient
            db.execute(
                """
                INSERT INTO patients
                    (first_name, last_name, identification, status, version, email, phone, address, created_at)
                VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
                """,
                (first, last, identification, status, email, phone, address,
                 f"2025-01-{index + 1:02d}T09:00:00Z"),
            )

        first_patient = db.execute(
            "SELECT id FROM patients WHERE identification = 'P-1001'"
        ).fetchone()
        db.execute(
            """
            INSERT INTO medical_history (patient_id, summary, details)
            VALUES (?, ?, ?)
            """,
            (first_patient["id"], "Annual examination", "No acute concerns noted."),
        )
    db.commit()


def patient_row(row):
    name = f'{row["first_name"]} {row["last_name"]}'.strip()
    return {
        "id": str(row["id"]),
        "name": name,
        "status": row["status"],
        "version": row["version"],
        "createdAt": row["created_at"],
        "registrationDate": row["created_at"],
        "registeredAt": row["created_at"],
        "identification": row["identification"],
        "identificationNumber": row["identification"],
    }


@app.before_request
def initialize_database():
    init_db()


@app.after_request
def add_cors_headers(response):
    response.headers.setdefault("Access-Control-Allow-Origin", "*")
    response.headers.setdefault("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key")
    response.headers.setdefault("Access-Control-Allow-Methods", "GET,PATCH,POST,OPTIONS")
    return response


@app.route("/api/patients", methods=["GET"])
def list_patients():
    rows = get_db().execute(
        """
        SELECT id, first_name, last_name, identification, status, version, created_at
        FROM patients
        ORDER BY id
        """
    ).fetchall()
    return jsonify([patient_row(row) for row in rows])


@app.route("/api/patients/<int:patient_id>", methods=["GET"])
def get_patient(patient_id):
    row = get_db().execute(
        """
        SELECT id, first_name, last_name, identification, status, version,
               created_at, email, phone, address
        FROM patients
        WHERE id = ?
        """,
        (patient_id,),
    ).fetchone()
    if row is None:
        return jsonify({"message": "Patient not found"}), 404
    return jsonify({
        "id": str(row["id"]),
        "firstName": row["first_name"],
        "lastName": row["last_name"],
        "email": row["email"],
        "phone": row["phone"],
        "address": row["address"],
    })


@app.route("/api/patients/<int:patient_id>/status", methods=["PATCH"])
def update_patient_status(patient_id):
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"message": "Invalid JSON body", "errors": {"body": ["JSON object required"]}}), 400

    status = body.get("status")
    expected_version = body.get("expectedVersion")
    if status not in ALLOWED_STATUSES:
        return jsonify({
            "message": "Validation failed",
            "errors": {"status": ["Must be active, inactive, or critical"]},
        }), 422
    if not isinstance(expected_version, int) or isinstance(expected_version, bool):
        return jsonify({
            "message": "Validation failed",
            "errors": {"expectedVersion": ["Must be an integer"]},
        }), 422

    db = get_db()
    db.execute("BEGIN IMMEDIATE")
    row = db.execute(
        """
        SELECT id, first_name, last_name, identification, status, version, created_at
        FROM patients
        WHERE id = ?
        """,
        (patient_id,),
    ).fetchone()
    if row is None:
        db.rollback()
        return jsonify({"message": "Patient not found"}), 404
    if row["version"] != expected_version:
        latest = patient_row(row)
        db.rollback()
        return jsonify({
            "message": "This patient changed since it was opened. Review the latest data before retrying.",
            "latestPatient": latest,
        }), 409

    db.execute(
        """
        UPDATE patients
        SET status = ?, version = version + 1
        WHERE id = ? AND version = ?
        """,
        (status, patient_id, expected_version),
    )
    updated = db.execute(
        """
        SELECT id, first_name, last_name, identification, status, version, created_at
        FROM patients
        WHERE id = ?
        """,
        (patient_id,),
    ).fetchone()
    db.commit()
    return jsonify(patient_row(updated))


@app.route("/api/patients/<int:patient_id>/medical-history", methods=["GET"])
def get_medical_history(patient_id):
    rows = get_db().execute(
        """
        SELECT id, summary, details
        FROM medical_history
        WHERE patient_id = ?
        ORDER BY id
        """,
        (patient_id,),
    ).fetchall()
    return jsonify([
        {"id": str(row["id"]), "summary": row["summary"], "details": row["details"]}
        for row in rows
    ])


@app.route("/api/appointments", methods=["POST"])
def create_appointment():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"message": "Invalid JSON body", "errors": {"body": ["JSON object required"]}}), 400

    errors = {}
    patient_id = body.get("patientId")
    appointment_date = body.get("date")
    appointment_time = body.get("time")
    appointment_type = body.get("appointmentType")

    if not isinstance(patient_id, int) or patient_id <= 0:
        errors.setdefault("patientId", []).append("Must reference a valid patient")
    if not isinstance(appointment_date, str):
        errors.setdefault("date", []).append("Date is required")
    else:
        try:
            parsed_date = date.fromisoformat(appointment_date)
            if parsed_date < date.today():
                errors.setdefault("date", []).append("Date cannot be in the past")
        except ValueError:
            errors.setdefault("date", []).append("Use YYYY-MM-DD format")
    if not isinstance(appointment_time, str):
        errors.setdefault("time", []).append("Time is required")
    else:
        try:
            datetime.strptime(appointment_time, "%H:%M")
        except ValueError:
            errors.setdefault("time", []).append("Use HH:MM format")
    if appointment_type not in ALLOWED_APPOINTMENT_TYPES:
        errors.setdefault("appointmentType", []).append(
            "Must be Consultation, Follow-up, or Check-up"
        )

    db = get_db()
    if isinstance(patient_id, int):
        patient = db.execute(
            "SELECT id FROM patients WHERE id = ?", (patient_id,)
        ).fetchone()
        if patient is None:
            errors.setdefault("patientId", []).append("Patient does not exist")

    if errors:
        return jsonify({"message": "Validation failed", "errors": errors}), 422

    idempotency_key = request.headers.get("Idempotency-Key")
    if idempotency_key:
        db.execute("BEGIN IMMEDIATE")
        existing = db.execute(
            "SELECT response_status, response_json FROM idempotency_keys WHERE key = ?",
            (idempotency_key,),
        ).fetchone()
        if existing:
            db.rollback()
            return app.response_class(
                existing["response_json"],
                status=existing["response_status"],
                mimetype="application/json",
            )
    else:
        db.execute("BEGIN IMMEDIATE")

    cursor = db.execute(
        """
        INSERT INTO appointments
            (patient_id, appointment_date, appointment_time, appointment_type,
             status, reason, notes, optional_information, created_at)
        VALUES (?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)
        """,
        (
            patient_id,
            appointment_date,
            appointment_time,
            appointment_type,
            str(body.get("reason", "")),
            str(body.get("notes", "")),
            str(body.get("optionalInformation", "")),
            datetime.now(timezone.utc).isoformat(),
        ),
    )
    appointment_id = cursor.lastrowid
    patient = db.execute(
        "SELECT first_name, last_name FROM patients WHERE id = ?",
        (patient_id,),
    ).fetchone()
    result = {
        "id": appointment_id,
        "patientId": patient_id,
        "patientName": f'{patient["first_name"]} {patient["last_name"]}',
        "date": appointment_date,
        "time": appointment_time,
        "status": "scheduled",
        "reason": str(body.get("reason", "")),
        "appointmentType": appointment_type,
        "notes": str(body.get("notes", "")),
        "optionalInformation": str(body.get("optionalInformation", "")),
    }
    response_json = json.dumps(result)
    if idempotency_key:
        db.execute(
            """
            INSERT INTO idempotency_keys (key, response_status, response_json, created_at)
            VALUES (?, 201, ?, ?)
            """,
            (idempotency_key, response_json, datetime.now(timezone.utc).isoformat()),
        )
    db.commit()
    return jsonify(result), 201


@app.route("/api/appointments", methods=["GET"])
def list_appointments():
    rows = get_db().execute(
        """
        SELECT a.id, a.patient_id, a.appointment_date, a.appointment_time,
               a.appointment_type, a.status, a.reason, a.notes,
               a.optional_information, p.first_name, p.last_name
        FROM appointments AS a
        JOIN patients AS p ON p.id = a.patient_id
        ORDER BY a.appointment_date, a.appointment_time, a.id
        """
    ).fetchall()
    return jsonify([
        {
            "id": row["id"],
            "patientId": row["patient_id"],
            "patientName": f'{row["first_name"]} {row["last_name"]}',
            "date": row["appointment_date"],
            "time": row["appointment_time"],
            "status": row["status"],
            "reason": row["reason"],
            "appointmentType": row["appointment_type"],
            "notes": row["notes"],
            "optionalInformation": row["optional_information"],
        }
        for row in rows
    ])


@app.route("/api/<path:_path>", methods=["OPTIONS"])
def options(_path):
    return "", 204


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
