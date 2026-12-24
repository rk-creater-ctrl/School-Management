// src/pages/ClassesPage.jsx
/* eslint-disable react-hooks/immutability */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { studentsAPI } from "../api";

function ClassesPage() {
  // classes is an array of strings like ["1A", "2B", "6A"]
  const [classes, setClasses] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  useEffect(() => {
    loadClasses();
  }, []);

  async function loadClasses() {
    try {
      setLoading(true);
      setError("");
      const res = await studentsAPI.getClasses(); // GET /students/classes/distinct
      console.log("Distinct classes from students:", res.data);
      setClasses(res.data || []);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.error || "Failed to load classes. Try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filtered = normalizedSearch
    ? classes.filter((name) =>
        (name || "").toLowerCase().includes(normalizedSearch)
      )
    : classes;

  return (
    <>
      {/* header */}
      <header
        style={{
          marginBottom: 16,
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: "1 1 auto" }}>
          <h1
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: -0.03,
              color: "#0f172a",
            }}
          >
            Classes
          </h1>
          <p
            style={{
              margin: "4px 0 0",
              color: "#475569",
              fontSize: 13,
            }}
          >
            Classes are fetched from students (like attendance). Click a class to
            manage homework and notices.
          </p>
        </div>
      </header>

      {error && (
        <div
          style={{
            padding: "10px 12px",
            marginBottom: 16,
            borderRadius: 12,
            background: "rgba(248,113,113,0.14)",
            color: "#fecaca",
            border: "1px solid rgba(248,113,113,0.5)",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {/* Search */}
      <section
        style={{
          marginBottom: 16,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: "1 1 260px", maxWidth: 360 }}>
          <div style={{ position: "relative" }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by class name…"
              style={{
                width: "100%",
                padding: "8px 32px 8px 12px",
                borderRadius: 999,
                border: "1px solid #cbd5e1",
                fontSize: 13,
                outline: "none",
                background: "#ffffff",
                color: "#0f172a",
              }}
            />
            <span
              style={{
                position: "absolute",
                right: 10,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: 11,
                color: "#6b7280",
              }}
            >
              /
            </span>
          </div>
        </div>
      </section>

      {/* table */}
      <section>
        {loading ? (
          <div
            style={{
              padding: 24,
              textAlign: "center",
              color: "#9ca3af",
              fontSize: 13,
            }}
          >
            Loading classes…
          </div>
        ) : (
          <div
            className="responsive-table"
            style={{
              borderRadius: 8,
              border: "1px solid #dbe3ef",
              overflowX: "auto",
              WebkitOverflowScrolling: "touch",
              background: "#ffffff",
              boxShadow: "0 2px 10px rgba(15,23,42,0.05)",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 12.5,
              }}
            >
              <thead
                style={{
                  background: "#530d84",
                }}
              >
                <tr>
                  <Th>Class</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <Td
                      colSpan={2}
                      style={{
                        textAlign: "center",
                        padding: 24,
                        color: "#9ca3af",
                      }}
                    >
                      No classes found.
                    </Td>
                  </tr>
                ) : (
                  filtered.map((name, index) => (
                    <tr
                      key={name}
                      style={{
                        background: index % 2 === 0 ? "#ffffff" : "#f8fafc",
                      }}
                    >
                      <Td>{name}</Td>
                      <Td>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/classes/${encodeURIComponent(name)}`)
                          }
                          style={{
                            border: "none",
                            background:
                              "linear-gradient(135deg,#3b82f6,#6366f1)",
                            color: "white",
                            padding: "4px 12px",
                            borderRadius: 999,
                            fontSize: 11,
                            cursor: "pointer",
                            boxShadow:
                              "0 10px 25px rgba(37,99,235,0.5)",
                          }}
                        >
                          Open
                        </button>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Th({ children }) {
  return (
    <th
      style={{
        textAlign: "left",
        padding: "10px 12px",
        borderBottom: "1px solid #6b21a8",
        fontWeight: 600,
        color: "#ffffff",
        whiteSpace: "nowrap",
        fontSize: 12,
      }}
    >
      {children}
    </th>
  );
}

function Td({ children, ...rest }) {
  return (
    <td
      style={{
        padding: "8px 12px",
        borderBottom: "1px solid #e2e8f0",
        color: "#0f172a",
        verticalAlign: "top",
      }}
      {...rest}
    >
      {children}
    </td>
  );
}

export default ClassesPage;