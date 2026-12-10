const ROWS = [
  ["Group 1", "OpenStax game agent", "Hex Settlers: Island Crosses and the quoted fact list for 12.2", "04AJ/openstax-game-agent", "No code license file; content CC BY-NC-SA 4.0"],
  ["Group 2", "AdaptivePath", "The ten-concept list and prerequisites, the textbook passages and figures, 320 multiple-choice questions, and the mastery rules", "Jiaweii816/AdaptivePath-Final", "AGPL-3.0; content CC BY-NC-SA 4.0"],
  ["Group 3", "Hypothesis Bench", "The test cross and Inside the pea experiments", "kuntuan0512/Hypothesis_Bench_OpenStax", "MIT"],
  ["Group 6", "Critical Lens", "78 critique items for 12.2, the misconception families, and the adaptive item picker", "munshisanowarraihan/critical-lens-workbench", "MIT; content CC BY 4.0"],
  ["Group 6", "Rasch model", "The ability model and 80 true/false items", "devanshan/raschmodelgradientdescent", "No license file"],
];
export default function Credits() {
  return (
    <div className="stack">
      <h1>Credits</h1>
      <p className="muted">This site combines the ELEC 631 Fall 2026 final projects. Each group's work is used as described below. Textbook content is from OpenStax Biology 2e, section 12.2, by Rice University.</p>
      <section className="card">
        <table>
          <thead><tr><th>Team</th><th>Project</th><th>What it contributes here</th><th>Repository</th><th>License</th></tr></thead>
          <tbody>{ROWS.map((r) => <tr key={r[3]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
      </section>
    </div>
  );
}
