
import { useEffect, useState } from "react";
import "./App.css";
// 從環境變數取得後端 API 網址
// 若未設定，則使用本機開發網址
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const roles = [
  {
    number: "01",
    name: "Starter",
    chinese: "發起者",
    description: "提出核心問題，建立討論起點。",
    responsibility: "提出問題、建立初始觀點，設定討論方向。",
  },
  {
    number: "02",
    name: "Moderator",
    chinese: "主持者",
    description: "維持討論焦點，推動討論進程。",
    responsibility: "掌握討論焦點、釐清意見差異，推動討論。",
  },
  {
    number: "03",
    name: "Supporter",
    chinese: "支持者",
    description: "補充證據，延伸他人觀點。",
    responsibility: "承接他人觀點，補充證據並延伸想法。",
  },
  {
    number: "04",
    name: "Arguer",
    chinese: "論證者",
    description: "建構主張，檢驗不同論點。",
    responsibility: "提出主張與理由，評估反方論點。",
  },
  {
    number: "05",
    name: "Summarizer",
    chinese: "總結者",
    description: "整合觀點，整理共識與分歧。",
    responsibility: "整理核心觀點，辨識共識與分歧。",
  },
];

const difficulties = [
  {
    id: "beginner",
    number: "01",
    name: "初級",
    english: "Beginner",
    description: "從熟悉的生活情境出發，練習表達基本觀點。",
    features: [
      "生活化、容易理解的討論主題",
      "觀點相對明確",
      "著重基本表達與觀點提出",
    ],
  },
  {
    id: "intermediate",
    number: "02",
    name: "中級",
    english: "Intermediate",
    description: "分析不同立場，練習提出理由與回應他人觀點。",
    features: [
      "需要比較不同立場",
      "需要提出理由與相關證據",
      "著重觀點承接與論證",
    ],
  },
  {
    id: "advanced",
    number: "03",
    name: "高級",
    english: "Advanced",
    description: "面對較複雜的議題，練習多角度分析與證據評估。",
    features: [
      "涉及多方立場與複雜議題",
      "需要評估證據與推論",
      "著重反方檢驗與觀點整合",
    ],
  },
];

function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [currentPage, setCurrentPage] = useState("home");
  const [selectedRole, setSelectedRole] = useState(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [apiResult, setApiResult] = useState(null);
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/health`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend connection failed");
        }
        return response.json();
      })
      .then((data) => setBackendStatus(data.status))
      .catch(() => setBackendStatus("offline"));
  }, []);

  const aiRoles = selectedRole
    ? roles.filter((role) => role.name !== selectedRole.name)
    : [];

  function goHome() {
    setCurrentPage("home");
    setSelectedRole(null);
    setSelectedDifficulty(null);
  }

  function goToRoleSelection() {
    setCurrentPage("roles");
    setSelectedRole(null);
    setSelectedDifficulty(null);
  }

  function goToDifficulty() {
    if (!selectedRole) return;
    setSelectedDifficulty(null);
    setCurrentPage("difficulty");
  }

  function goBackToRoles() {
    setSelectedDifficulty(null);
    setCurrentPage("roles");
  }

  async function startTraining() {
    if (!selectedRole || !selectedDifficulty || submitting) return;

    setSubmitting(true);
    setApiError("");
    setApiResult(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/training/config`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            student_role: selectedRole.name,
            difficulty: selectedDifficulty.id,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "訓練設定傳送失敗");
      }

      setApiResult(data.training_config);
    } catch (error) {
      setApiError(error.message || "無法連接後端，請確認伺服器是否正常運作。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app">
      <header className="navbar">
        <div
          className="brand"
          onClick={goHome}
          role="button"
          tabIndex={0}
        >
          <div className="brand-icon">5</div>
          <span>FiveRole AI</span>
        </div>

        <div className="system-status">
          <span className={`status-dot ${backendStatus}`} />
          {backendStatus === "online"
            ? "系統已連線"
            : backendStatus === "checking"
              ? "正在連線..."
              : "後端尚未連線"}
        </div>
      </header>

      {currentPage === "home" ? (
        <main className="main">
          <section className="hero">
            <div className="eyebrow">AI COLLABORATIVE LEARNING</div>

            <h1>
              FiveRole
              <br />
              <span>AI Training System</span>
            </h1>

            <p className="description">
              透過五種討論角色與 AI Agent 協作，
              <br />
              培養學生的討論、思辨與論證能力。
            </p>

            <button className="start-button" onClick={goToRoleSelection}>
              開始訓練 <span>→</span>
            </button>
          </section>

          <section className="roles-section">
            <div className="section-heading">
              <div>
                <div className="eyebrow">FIVE DISCUSSION ROLES</div>
                <h2>五種討論角色</h2>
              </div>
              <p>每一種角色都有不同的討論責任</p>
            </div>

            <div className="role-grid">
              {roles.map((role) => (
                <article className="role-card" key={role.number}>
                  <span className="role-number">{role.number}</span>
                  <h3>{role.name}</h3>
                  <div className="role-chinese">{role.chinese}</div>
                  <p>{role.description}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="workflow">
            <div className="eyebrow">HOW IT WORKS</div>
            <h2>訓練流程</h2>

            <div className="workflow-grid">
              {[
                "選擇討論角色",
                "設定訓練難度",
                "與四個 AI Agent 討論",
                "取得能力評估報告",
              ].map((step, index) => (
                <div className="workflow-item" key={step}>
                  <span>0{index + 1}</span>
                  <p>{step}</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      ) : currentPage === "roles" ? (
        <main className="main role-selection-page">
          <button className="back-button" onClick={goHome}>
            ← 返回首頁
          </button>

          <section className="selection-heading">
            <div className="eyebrow">STEP 01 · ROLE SELECTION</div>
            <h1>選擇你的討論角色</h1>
            <p>
              請選擇本次討論中要扮演的角色。
              <br />
              其餘四種角色將由 AI Agent 負責。
            </p>
          </section>

          <section className="role-grid selection-grid">
            {roles.map((role) => (
              <button
                type="button"
                className={`role-card selectable-card ${
                  selectedRole?.name === role.name ? "selected" : ""
                }`}
                key={role.number}
                onClick={() => setSelectedRole(role)}
              >
                <span className="role-number">{role.number}</span>
                <h3>{role.name}</h3>
                <div className="role-chinese">{role.chinese}</div>
                <p>{role.description}</p>
                <span className="select-label">
                  {selectedRole?.name === role.name
                    ? "✓ 已選擇"
                    : "選擇此角色"}
                </span>
              </button>
            ))}
          </section>

          {selectedRole && (
            <section className="selection-result">
              <div className="eyebrow">YOUR ROLE</div>
              <h2>
                {selectedRole.name}
                <span> · {selectedRole.chinese}</span>
              </h2>
              <p className="selected-description">
                {selectedRole.responsibility}
              </p>

              <div className="agent-panel">
                <h3>本次討論的四個 AI Agent</h3>
                <p>以下四個角色將與你共同參與討論：</p>

                <div className="agent-list">
                  {aiRoles.map((role) => (
                    <div className="agent-item" key={role.name}>
                      <span>{role.number}</span>
                      <div>
                        <strong>{role.name}</strong>
                        <small>{role.chinese}</small>
                      </div>
                      <span className="agent-tag">AI Agent</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="evaluator-note">
                <strong>主要評估者：{selectedRole.name} AI Agent</strong>
                <p>
                  此角色的 AI Agent 不參與本次討論，將於討論結束後，
                  根據你的對話表現進行主要能力評估。
                </p>
              </div>

              <button
                className="start-button continue-button"
                onClick={goToDifficulty}
              >
                確認角色，繼續設定 <span>→</span>
              </button>
            </section>
          )}
        </main>
      ) : (
        <main className="main difficulty-page">
          <button className="back-button" onClick={goBackToRoles}>
            ← 返回角色選擇
          </button>

          <section className="selection-heading">
            <div className="eyebrow">STEP 02 · DIFFICULTY SETTING</div>
            <h1>選擇訓練難度</h1>
            <p>
              請依照你希望挑戰的程度，選擇本次討論的難度。
              <br />
              不同難度會影響後續討論主題的複雜程度。
            </p>
          </section>

          <section className="difficulty-grid">
            {difficulties.map((difficulty) => (
              <button
                type="button"
                key={difficulty.id}
                className={`difficulty-card ${
                  selectedDifficulty?.id === difficulty.id ? "selected" : ""
                }`}
                onClick={() => setSelectedDifficulty(difficulty)}
              >
                <span className="role-number">{difficulty.number}</span>
                <h2>{difficulty.name}</h2>
                <div className="difficulty-english">
                  {difficulty.english}
                </div>
                <p>{difficulty.description}</p>

                <ul>
                  {difficulty.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>

                <span className="select-label">
                  {selectedDifficulty?.id === difficulty.id
                    ? "✓ 已選擇"
                    : "選擇此難度"}
                </span>
              </button>
            ))}
          </section>

          {selectedDifficulty && (
            <section className="selection-result difficulty-summary">
              <div className="eyebrow">TRAINING CONFIGURATION</div>
              <h2>訓練設定確認</h2>

              <div className="config-list">
                <div>
                  <span>學生角色</span>
                  <strong>
                    {selectedRole.name} · {selectedRole.chinese}
                  </strong>
                </div>
                <div>
                  <span>訓練難度</span>
                  <strong>
                    {selectedDifficulty.name} · {selectedDifficulty.english}
                  </strong>
                </div>
                <div>
                  <span>AI 討論角色</span>
                  <strong>{aiRoles.map((role) => role.name).join("、")}</strong>
                </div>
                <div>
                  <span>主要評估者</span>
                  <strong>{selectedRole.name} AI Agent</strong>
                </div>
              </div>

              <button
                className="start-button continue-button"
                onClick={startTraining}
                disabled={submitting}
              >
                {submitting ? "正在傳送設定..." : "確認設定"}
                {!submitting && <span>→</span>}
              </button>
              {apiError && (
                <div className="api-error">
                  <strong>設定傳送失敗</strong>
                  <p>{apiError}</p>
                </div>
              )}

              {apiResult && (
                <div className="api-success">
                  <div className="eyebrow">BACKEND RESPONSE</div>
                  <h3>訓練設定已成功建立</h3>

                  <p>學生角色：{apiResult.student_role}</p>
                  <p>訓練難度：{apiResult.difficulty_name}</p>
                  <p>AI Agent：{apiResult.ai_roles.join("、")}</p>
                  <p>主要評估者：{apiResult.primary_evaluator}</p>
                </div>
              )}
            </section>
          )}
        </main>
      )}

      <footer>
        FiveRole AI · Five-Role Collaborative Discussion Training System
      </footer>
    </div>
  );
}

export default App;
