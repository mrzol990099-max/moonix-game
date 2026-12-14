                  <p>{description}</p>
                  <small>{status}</small>
                </div>
                {url ? (
                  <a
                    className="earn-task-button earn-task-link"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    OPEN
                  </a>
                ) : (
                  <button type="button" className="earn-task-button" disabled>
                    SOON
                  </button>
                )}
              </div>
            ))}
          </div>

          <p className="earn-note">
            Rewards will activate after AdsGram and partner verification are connected.
          </p>
        </section>
      )}

      {activeTab === "RANK" && (
        <section className="upgrade-section rank-section tab-enter tab-panel-rank">
          <span className="section-label">MOONIX COMMUNITY</span>
          <h2>LEADERBOARD</h2>

          <div className="rank-summary">
            <div className="rank-summary-icon">♛</div>
            <div>
              <span>YOUR CURRENT RANK</span>
              <strong>#{userRank}</strong>
            </div>
            <div className="rank-summary-points">
              <span>BALANCE</span>
              <strong>{formatMP(points)} MP</strong>
            </div>
          </div>

          <div className="leaderboard-list">
            {leaderboard.map((entry) => (
              <div
                className={`leaderboard-row ${entry.isUser ? "leaderboard-row-user" : ""}`}
                key={entry.name}
              >
                <span className={`leaderboard-place place-${entry.rank}`}>
                  {entry.rank <= 3 ? ["♛", "②", "③"][entry.rank - 1] : entry.rank}
                </span>
                <div className="leaderboard-player">
                  <strong>{entry.name}</strong>
                  <small>{entry.isUser ? "YOU · MOONIX EXPLORER" : "MOONIX EXPLORER"}</small>
                </div>
                <span className="leaderboard-score">{formatMP(entry.points)} MP</span>
              </div>
            ))}
          </div>

          <p className="rank-note">Ranking updates automatically with your Moonix Points.</p>
        </section>
      )}

      <nav className="bottom-nav">
        {["HOME", "EARN", "UPGRADE", "RANK"].map((tab) => (
          <button
            key={tab}
            className={`nav-button ${activeTab === tab ? "active" : ""}`}
            onClick={() => {
              setActiveTab(tab);
              setNotice("");
            }}
          >
            <span className="nav-icon">
              <NavIcon tab={tab as NavTab} />
            </span>
            <span>{tab}</span>
          </button>
        ))}
      </nav>

      <footer>MOONIX UNIVERSE © 2026</footer>
    </main>
  );
}

export default App;
