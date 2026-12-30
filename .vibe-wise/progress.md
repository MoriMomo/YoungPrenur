# Learning Progress

## Topic: Feature Engineering (Schedule Tasks -> Numbers)
- Introduced: Why ML models need fixed-width numeric vectors (`task_features()` in `backend/ml/features.py`) instead of raw task text/dates, 9 numeric features + 9 `wc_*` one-hot flags.
- Demonstrated understanding: None yet.
- Needs reinforcement: Order-dependent keyword matching in `infer_category()`.

## Topic: Model Evaluation (ROC-AUC)
- Introduced: What ROC-AUC measures (ranking late tasks above on-time tasks across all probability thresholds) and how MDIP's `0.7948` compares to `0.5277` baseline.
- Demonstrated understanding: Engaged with threshold trade-off.
- Needs reinforcement: Direction of raising a cutoff threshold (`0.31` -> `0.70` means stricter = fewer false alarms, not more) and that ROC-AUC is threshold-invariant.

## Topic: Gradient Boosting & XGBoost
- Introduced: Sequential error-correcting decision trees, `MODEL_PARAMS` (`max_depth=3`, `reg_alpha=0.5`, `reg_lambda=3.0`, `min_child_weight=3`) in `backend/ml/train.py`, and overfitting vs generalization.
- Demonstrated understanding: Recognized compute cost and training-accuracy increase from deeper trees.
- Needs reinforcement: Why deeper trees hurt held-out accuracy on small datasets (overfitting).

## Topic: Two-Stage Hurdle Model & Domino Propagation
- Introduced: Splitting `P(slip)` (Model 1) and `E[slip days | slip]` (Model 2) so zeros don't pull predictions toward meaningless averages, plus dependency propagation.
- Demonstrated understanding: Recognized that a critical-path slip on Task A cascades to dependent tasks and threatens the project deadline.
- Needs reinforcement: None yet.

## Pending decision
- Decision: Stage 3 — Monte Carlo Simulation (`simulate_project()` in `backend/ml/predictor.py`)
- Stage: awaiting reasoning
- Proposed approach: Explain 2,000 simulated futures, P50 vs P80, and correlated project-wide shocks (`Gamma` frailty).
- Awaited reply: Learner's intuition on why MDIP reports both P50 and P80 instead of a single average delay number.
