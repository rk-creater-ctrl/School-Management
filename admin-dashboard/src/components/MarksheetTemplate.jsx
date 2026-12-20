import { getSchoolLogoForClass, getSchoolNameForClass, resolveMediaUrl } from "../utils/branding";
import {
  calculateMarksheetTotals,
  dateToWords,
  formatDateDDMMYYYY,
  formatWeightage,
  hasNumericValue,
} from "../utils/marksheet";

function MarksheetTemplate({
  exam = {},
  student = {},
  subjects = [],
  totals: providedTotals,
  settings = {},
  meta = {},
  className: extraClassName = "",
}) {
  const className = student.className || exam.groupName || "";
  const section = student.section || meta.section || "";
  const schoolName =
    String(meta.schoolName || student.schoolName || "").trim() ||
    getSchoolNameForClass(settings, className);
  const logoUrl =
    resolveMediaUrl(meta.logoUrl || "") ||
    getSchoolLogoForClass(settings, className, schoolName);
  const studentPhotoUrl = resolveMediaUrl(
    meta.studentPhotoUrl || student.photoUrl || student.profilePhotoUrl || ""
  );

  const addressLine =
    String(meta.address || "").trim() ||
    [settings.address, settings.city, settings.state]
      .map((item) => String(item || "").trim())
      .filter(Boolean)
      .join(" ");

  const districtValue = String(meta.district || settings.district || settings.city || "").trim();
  const districtLine = districtValue
    ? districtValue.toUpperCase().startsWith("DISTRICT")
      ? districtValue.toUpperCase()
      : `DISTRICT - ${districtValue.toUpperCase()}${settings.state ? "" : " (M.P.)"}`
    : "";

  const examMonthLabel = String(
    meta.examMonth || exam.payload?.examMonth || exam.title || student.examName || ""
  )
    .trim()
    .toUpperCase();
  const sessionLabel = String(
    meta.academicYear || exam.payload?.academicYear || student.academicYear || settings.academicYear || ""
  ).trim();
  const diseCode = String(meta.diseCode || exam.payload?.diseCode || settings.diseCode || "").trim();
  const schoolCode = String(
    meta.schoolCode || exam.payload?.schoolCode || settings.schoolCode || ""
  ).trim();
  const medium = String(
    meta.medium || student.medium || exam.payload?.medium || settings.defaultMedium || "ENGLISH"
  )
    .trim()
    .toUpperCase();

  const sNo = String(meta.sNo ?? student.sNo ?? "").trim();
  const rollNo = String(meta.rollNo ?? student.rollNo ?? "").trim();
  const enrolmentNo = String(
    meta.enrolmentNo ?? student.enrolmentNo ?? student.admissionNo ?? ""
  ).trim();
  const sssmid = String(meta.sssmid ?? student.sssmid ?? student.childId ?? "").trim();
  const apaarId = String(meta.apaarId ?? student.apaarId ?? "").trim();
  const scholarNo = String(
    meta.scholarNo ?? student.scholarNo ?? student.studentCode ?? ""
  ).trim();

  const dobValue = meta.dob ?? student.dob ?? "";
  const dobFormatted = formatDateDDMMYYYY(dobValue);
  const dobWords = dateToWords(dobValue);

  const computed = providedTotals?.rows ? providedTotals : calculateMarksheetTotals(subjects);
  const shortFooterAddress = [settings.city || districtValue, settings.state]
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .join(", ");

  const studentDisplayName = String(student.name || "").trim().toUpperCase();

  return (
    <article className={`official-marksheet print-area ${extraClassName}`.trim()}>
      <div className="official-marksheet-frame">
        <header className="official-ms-header">
          <div className="official-ms-logo-wrap">
            {logoUrl ? (
              <img className="official-ms-logo" src={logoUrl} alt={`${schoolName} logo`} />
            ) : (
              <div className="official-ms-logo-fallback">LOGO</div>
            )}
          </div>

          <div className="official-ms-title-block">
            <h1>{schoolName.toUpperCase()}</h1>
            {addressLine && <p className="official-ms-address">{addressLine}</p>}
            {districtLine && <p className="official-ms-district">{districtLine}</p>}
            <h2 className="official-ms-heading">MARKSHEET</h2>
          </div>

          <div className="official-ms-photo-card">
            <div className="official-ms-photo-box">
              {studentPhotoUrl ? (
                <img src={studentPhotoUrl} alt={studentDisplayName || "Student"} />
              ) : (
                <span>Student Photo</span>
              )}
            </div>
            <div className="official-ms-photo-name">{studentDisplayName || "STUDENT NAME"}</div>
          </div>
        </header>

        <div className="official-ms-submeta">
          <div className="official-ms-submeta-left">
            <div className="official-ms-exam-month">{examMonthLabel || "\u00A0"}</div>
            <div>
              <strong>CLASS -</strong>{" "}
              <span>{[className, section].filter(Boolean).join(" ") || "-"}</span>
            </div>
          </div>
          <div className="official-ms-submeta-center">
            <strong>SESSION -</strong> <span>{sessionLabel || "-"}</span>
          </div>
          <div className="official-ms-submeta-right">
            <strong>DISE CODE -</strong> <span>{diseCode || "-"}</span>
          </div>
        </div>

        <table className="official-ms-id-table">
          <thead>
            <tr>
              <th>S. NO.</th>
              <th>ROLL NO.</th>
              <th>ENROLMENT NO.</th>
              <th>SSSMID</th>
              <th>APPAR ID</th>
              <th>SCHOLAR NO.</th>
              <th>SCHOOL CODE</th>
              <th>MEDIUM</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{sNo || "\u00A0"}</td>
              <td>{rollNo || "\u00A0"}</td>
              <td>{enrolmentNo || "\u00A0"}</td>
              <td>{sssmid || "\u00A0"}</td>
              <td>{apaarId || "\u00A0"}</td>
              <td>{scholarNo || "\u00A0"}</td>
              <td>{schoolCode || "\u00A0"}</td>
              <td>{medium || "\u00A0"}</td>
            </tr>
          </tbody>
        </table>

        <section className="official-ms-personal">
          <div className="official-ms-personal-row">
            <span>SHRI/SMT/KUMARI -</span>
            <strong>{studentDisplayName || "-"}</strong>
          </div>
          <div className="official-ms-personal-row">
            <span>FATHER&apos;S NAME SHRI -</span>
            <strong>{String(student.fatherName || "").trim().toUpperCase() || "-"}</strong>
          </div>
          <div className="official-ms-personal-row">
            <span>MOTHER&apos;S NAME SMT. -</span>
            <strong>{String(student.motherName || "").trim().toUpperCase() || "-"}</strong>
          </div>
          <div className="official-ms-personal-row">
            <span>DATE OF BIRTH -</span>
            <strong>
              {dobFormatted ? (
                <>
                  <span>{dobFormatted}</span>
                  {dobWords && <span className="official-ms-dob-words">{dobWords}</span>}
                </>
              ) : (
                "-"
              )}
            </strong>
          </div>
        </section>

        <table className="official-ms-marks-table">
          <colgroup>
            <col style={{ width: "17%" }} />
            <col style={{ width: "5.5%" }} />
            <col style={{ width: "5.5%" }} />
            <col style={{ width: "5.5%" }} />
            <col style={{ width: "5.5%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "8.5%" }} />
            <col style={{ width: "8.5%" }} />
            <col style={{ width: "5.5%" }} />
            <col style={{ width: "7%" }} />
            <col style={{ width: "7.5%" }} />
            <col style={{ width: "8%" }} />
          </colgroup>
          <thead>
            <tr>
              <th className="official-ms-section-banner" colSpan={13}>
                EDUCATIONAL PERFORMANCE
              </th>
            </tr>
            <tr>
              <th rowSpan={3} className="official-ms-col-subject">
                SUBJECT
              </th>
              <th colSpan={2} rowSpan={2}>
                MAXIMUM
                <br />
                MARKS
              </th>
              <th colSpan={2} rowSpan={2}>
                MINIMUM
                <br />
                MARKS
              </th>
              <th rowSpan={3}>
                ANNUAL
                <br />
                OBTAINED
                <br />
                MARKS
                <br />
                THEORY
              </th>
              <th colSpan={3}>PRACTICAL/PROJECT</th>
              <th colSpan={2}>
                TOTAL
                <br />
                (IN ROUND)
              </th>
              <th rowSpan={3}>
                GRAND
                <br />
                TOTAL
              </th>
              <th rowSpan={3}>REMARK</th>
            </tr>
            <tr>
              <th>
                ANNUAL
                <br />
                OBTAINED
                <br />
                MARKS
                <br />
                PRACTICAL/
                <br />
                PROJECT
              </th>
              <th>
                5%
                <br />
                WEIGHTAGE
                <br />
                OF
                <br />
                QUARTERLY
                <br />
                EXAM
                <br />
                (TH+PR)
              </th>
              <th>
                5%
                <br />
                WEIGHTAGE
                <br />
                OF HALF
                <br />
                YEARLY
                <br />
                EXAM
                <br />
                (TH+PR)
              </th>
              <th rowSpan={2}>TH</th>
              <th>PR</th>
            </tr>
            <tr>
              <th>TH</th>
              <th>PR</th>
              <th>TH</th>
              <th>PR</th>
              <th>(I)</th>
              <th>(II)</th>
              <th>(III)</th>
              <th>(I+II+III)</th>
            </tr>
          </thead>
          <tbody>
            {computed.rows.map((row, index) => (
              <tr key={`${row.name}-${index}`}>
                <td className="official-ms-subject-cell">{row.displayName || "-"}</td>
                <td className="official-ms-max-cell">{row.theoryMax || 0}</td>
                <td className="official-ms-max-cell">{row.practicalMax || 0}</td>
                <td>{hasNumericValue(row.theoryMin) ? row.theoryMin : row.passingMarks || 0}</td>
                <td>{hasNumericValue(row.practicalMin) ? row.practicalMin : 0}</td>
                <td className="official-ms-bold-cell">
                  {hasNumericValue(row.theory) ? row.rawTheory : "-"}
                </td>
                <td className="official-ms-bold-cell">
                  {hasNumericValue(row.practical) ? row.rawPractical : "-"}
                </td>
                <td>{formatWeightage(row.quarterlyWeight)}</td>
                <td>{formatWeightage(row.halfYearlyWeight)}</td>
                <td className="official-ms-bold-cell">{row.roundedTheory}</td>
                <td className="official-ms-bold-cell">{row.roundedPractical}</td>
                <td className="official-ms-bold-cell">{row.grandTotal}</td>
                <td className="official-ms-bold-cell">{row.remarkText}</td>
              </tr>
            ))}
            <tr className="official-ms-total-row">
              <td>TOTAL</td>
              <td className="official-ms-max-cell">{computed.maxTheoryTotal}</td>
              <td className="official-ms-max-cell">{computed.maxPracticalTotal}</td>
              <td>{"\u00A0"}</td>
              <td>{"\u00A0"}</td>
              <td>{"\u00A0"}</td>
              <td>{"\u00A0"}</td>
              <td>{"\u00A0"}</td>
              <td>{"\u00A0"}</td>
              <td>{computed.obtainedTheoryTotal}</td>
              <td>{computed.obtainedPracticalTotal}</td>
              <td>{computed.obtained}</td>
              <td>{"\u00A0"}</td>
            </tr>
          </tbody>
        </table>

        <table className="official-ms-summary-table">
          <thead>
            <tr>
              <th>EXAM RESULT</th>
              <th>MAX. MARKS</th>
              <th>TOTAL MARKS</th>
              <th>PERCENTAGE</th>
              <th>GRADE</th>
              <th>DIVISION</th>
              <th>ENVIRONMENTAL EDUCATION &amp; DISASTER MANAGEMENT GRADE</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="official-ms-bold-cell">
                {String(meta.examResult || computed.examResultLabel || "").toUpperCase()}
              </td>
              <td className="official-ms-max-cell">{computed.maximum}</td>
              <td className="official-ms-bold-cell">{computed.obtained}</td>
              <td className="official-ms-bold-cell">{computed.percentage.toFixed(2)}%</td>
              <td className="official-ms-bold-cell">{meta.grade || computed.grade}</td>
              <td className="official-ms-bold-cell">{meta.division || computed.division}</td>
              <td className="official-ms-bold-cell">{meta.envGrade || "\u00A0"}</td>
            </tr>
            <tr>
              <td colSpan={7} className="official-ms-words-cell">
                <span>TOTAL MARKS IN WORDS - </span>
                <strong>{computed.totalInWords}</strong>
              </td>
            </tr>
          </tbody>
        </table>

        <footer className="official-ms-signatures">
          <div className="official-ms-sign-col">
            <span>Signature of Class Teacher</span>
          </div>
          <div className="official-ms-sign-col">
            <span>Signature of Exam Incharge</span>
          </div>
          <div className="official-ms-sign-col official-ms-principal-col">
            <div className="official-ms-seal-text">
              <strong>Principal</strong>
              <div>{schoolName}</div>
              {shortFooterAddress && <small>{shortFooterAddress}</small>}
            </div>
            <span>Seal and Signature of Principal</span>
          </div>
        </footer>
      </div>
    </article>
  );
}

export default MarksheetTemplate;
