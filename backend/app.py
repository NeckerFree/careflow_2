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

    seed_patients = [
        ("Ada", "Lovelace", "P-1001", "active", "ada@example.com", "555-0101", "12 Analytical Way"),
        ("Grace", "Hopper", "P-1002", "critical", "grace@example.com", "555-0102", "42 Compiler Lane"),
        ("Alan", "Turing", "P-1003", "inactive", "alan@example.com", "555-0103", "7 Enigma Road"),
        ("Katherine", "Johnson", "P-1004", "active", "katherine@example.com", "555-0104", "15 Orbital Avenue"),
        ("Dorothy", "Vaughan", "P-1005", "active", "dorothy@example.com", "555-0105", "24 NACA Street"),
        ("Mary", "Jackson", "P-1006", "active", "mary.jackson@example.com", "555-0106", "33 Aerospace Drive"),
        ("Margaret", "Hamilton", "P-1007", "critical", "margaret.hamilton@example.com", "555-0107", "8 Apollo Road"),
        ("Edsger", "Dijkstra", "P-1008", "inactive", "edsger.dijkstra@example.com", "555-0108", "21 Algol Street"),
        ("Barbara", "Liskov", "P-1009", "active", "barbara.liskov@example.com", "555-0109", "19 Data Lane"),
        ("Donald", "Knuth", "P-1010", "active", "donald.knuth@example.com", "555-0110", "4 Algorithm Avenue"),
        ("Radia", "Perlman", "P-1011", "active", "radia.perlman@example.com", "555-0111", "11 Spanning Tree Way"),
        ("James", "Gosling", "P-1012", "inactive", "james.gosling@example.com", "555-0112", "12 Virtual Machine Road"),
        ("Tim", "Berners-Lee", "P-1013", "active", "tim.bernerslee@example.com", "555-0113", "1 Web Avenue"),
        ("Brendan", "Eich", "P-1014", "inactive", "brendan.eich@example.com", "555-0114", "25 Script Lane"),
        ("Carol", "Shaw", "P-1015", "active", "carol.shaw@example.com", "555-0115", "18 Pixel Parkway"),
        ("John", "Backus", "P-1016", "inactive", "john.backus@example.com", "555-0116", "6 Fortran Court"),
        ("Jean", "Sammet", "P-1017", "active", "jean.sammet@example.com", "555-0117", "9 Cobol Circle"),
        ("Frances", "Allen", "P-1018", "critical", "frances.allen@example.com", "555-0118", "22 Compiler Court"),
        ("Annie", "Jump-Cannon", "P-1019", "active", "annie.cannon@example.com", "555-0119", "31 Spectral Street"),
        ("Chien-Shiung", "Wu", "P-1020", "active", "chien.wu@example.com", "555-0120", "45 Parity Place"),
        ("Mae", "Jemison", "P-1021", "active", "mae.jemison@example.com", "555-0121", "7 Shuttle Road"),
        ("Sally", "Ride", "P-1022", "inactive", "sally.ride@example.com", "555-0122", "23 Launch Lane"),
        ("Valentina", "Tereshkova", "P-1023", "active", "valentina.tereshkova@example.com", "555-0123", "10 Orbit Avenue"),
        ("Joan", "Clarke", "P-1024", "critical", "joan.clarke@example.com", "555-0124", "14 Cryptograph Way"),
        ("Gladys", "West", "P-1025", "active", "gladys.west@example.com", "555-0125", "36 GPS Parkway"),
    ]

    for index, patient in enumerate(seed_patients):
        first, last, identification, status, email, phone, address = patient
        existing = db.execute(
            "SELECT id FROM patients WHERE identification = ?",
            (identification,),
        ).fetchone()
        if existing is None:
            db.execute(
                """
                INSERT INTO patients
                    (first_name, last_name, identification, status, version, email, phone, address, created_at)
                VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
                """,
                (first, last, identification, status, email, phone, address,
                 f"2025-01-{(index % 28) + 1:02d}T09:00:00Z"),
            )

    first_patient = db.execute(
        "SELECT id FROM patients WHERE identification = 'P-1001'"
    ).fetchone()
    if first_patient is not None:
        history_exists = db.execute(
            "SELECT 1 FROM medical_history WHERE patient_id = ?",
            (first_patient["id"],),
        ).fetchone()
        if history_exists is None:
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
    search = request.args.get("search", "").strip().lower()
    status = request.args.get("status", "all")
    sort = request.args.get("sort", "name")
    order = request.args.get("order", "asc")

    try:
        page = int(request.args.get("page", "1"))
    except ValueError:
        page = 1
    page = max(page, 1)

    if status not in {"all", *ALLOWED_STATUSES}:
        status = "all"
    if sort not in {"name", "createdAt"}:
        sort = "name"
    if order not in {"asc", "desc"}:
        order = "asc"

    conditions = []
    parameters = []
    if status != "all":
        conditions.append("status = ?")
        parameters.append(status)
    if search:
        conditions.append(
            "(LOWER(first_name || ' ' || last_name) LIKE ? "
            "OR LOWER(id) LIKE ? OR LOWER(identification) LIKE ?)"
        )
        search_pattern = f"%{search}%"
        parameters.extend([search_pattern, search_pattern, search_pattern])

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    count_row = get_db().execute(
        f"SELECT COUNT(*) FROM patients {where_clause}",
        parameters,
    ).fetchone()
    total = count_row[0]
    page_size = 10
    total_pages = max(1, (total + page_size - 1) // page_size)
    page = min(page, total_pages)

    sort_column = (
        "created_at"
        if sort == "createdAt"
        else "LOWER(first_name || ' ' || last_name)"
    )
    sql_order = "ASC" if order == "asc" else "DESC"
    rows = get_db().execute(
        f"""
        SELECT id, first_name, last_name, identification, status, version, created_at
        FROM patients
        {where_clause}
        ORDER BY {sort_column} {sql_order}
        LIMIT ? OFFSET ?
        """,
        [*parameters, page_size, (page - 1) * page_size],
    ).fetchall()

    return jsonify({
        "items": [patient_row(row) for row in rows],
        "totalPages": total_pages,
    })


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
    if isinstance(appointment_date, str) and isinstance(appointment_time, str):
        try:
            appointment_datetime = datetime.strptime(
                f"{appointment_date} {appointment_time}",
                "%Y-%m-%d %H:%M",
            )
            if appointment_datetime <= datetime.now():
                errors.setdefault("time", []).append(
                    "Appointment date and time must be in the future"
                )
        except ValueError:
            pass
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
    status = request.args.get("status")
    patient_id = request.args.get("patientId")
    appointment_date = request.args.get("date")

    conditions = []
    parameters = []
    if status:
        conditions.append("a.status = ?")
        parameters.append(status)
    if patient_id:
        try:
            parameters.append(int(patient_id))
            conditions.append("a.patient_id = ?")
        except ValueError:
            return jsonify([]), 200
    if appointment_date:
        conditions.append("a.appointment_date = ?")
        parameters.append(appointment_date)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    rows = get_db().execute(
        f"""
        SELECT a.id, a.patient_id, a.appointment_date, a.appointment_time,
               a.appointment_type, a.status, a.reason, a.notes,
               a.optional_information, p.first_name, p.last_name
        FROM appointments AS a
        JOIN patients AS p ON p.id = a.patient_id
        {where_clause}
        ORDER BY a.appointment_date, a.appointment_time, a.id
        """,
        parameters,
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
