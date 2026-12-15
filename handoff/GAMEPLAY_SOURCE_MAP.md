# Gameplay research entry points

Use the actual data and code rather than conversational estimates. `current/engine/total_config.json` is the archived original configuration; `current/engine/main.min_b522e809.js` is the original compiled implementation. The local offline shop uses additional JS policy, so original `diamondStore` alone cannot establish local voucher prices. `config_inventory.json` lists all tables and observed counts.

| Topic | Configuration / implementation entry points |
|---|---|
| Goods, margin, unlocks and special demand | `goods` (142 rows), `language_goods_name-hk`, `npc`, `condition`, `visitor`, `visitorRate`, `isWellBuy`, `YHVisitorPurchaseAction` |
| Combos and display | `goodsCombo` (176 rows), `case`, `clerkAction`, `YHCaseProxy`, `YHGoodItemInfo`; check price flat/percent, adjacency, slot and stacking logic |
| Truck capacity and penalties | `truckBase`, `truckReform`, `truckStartTime`, `emergencyEvent`, `condition`, `YHTruckProxy`, `YHTruckMananger`; distinguish overload ratio rounding, arrival delay, fine and cargo-loss events |
| Reviews and customer demand | `actionFeedback`, `praiseAffect`, `visitorRate`, `visitor`, `role_dialogue_config`; separate feedback units from derived popularity |
| Employees | `clerkSkills`, `clerkSkillEffect`, `clerkSkillMutex`, `clerkAttrib`, `clerkParam`, `clerkAction`, `clerkLvInfo`, `clerkPotential`, `clerkSPInfo`, `YHClerkProxy`, `YHClerk`; do not infer effect solely from localized skill descriptions |
| Finance and tax | `gameConfig`, `bank`, `dailyConfig`, `YHFinancialInfo`, `YHLogicContext`; inspect actual progressive calculations and rounding |
| Shop and point economy | `diamondStore`, `diamondProp`, `vipCard`, `rechargeReward`, `eventsConfig`, `eventsDef`, `adReward`, `adCountReward`; `shopState`, `credit`, `purchase`, `redeem`, `firstGiftDefinition11` in current offline JS |
| Friends and competition | `pvpBase`, `pvpMap`, `pvpSeason`, `pvpRobot`, `pvpReward`, `interactionConfig`; `b3World`, `b3Settle`, `b3Replay`, `nativeReplay1` |
| Fast-forward | `KinBeta1.phase`, `dayLifecycleB1`, `auto13Completed`, `auto13Plan`, `auto13Step`, `auto13Run`, `Kin11Core.plan` |

Current original table has nine `isWellBuy=1` goods; their IDs are captured in the config inventory. Always validate conditions and runtime behavior (including unavailable/unsold items) before implementing safety stock. Suggested future optimization: prioritize avoiding stockout of these products, then optimize expected realized margin per scarce capacity, taking account of combos, actual demand and available cash. This is a proposed strategy, NOT an implemented 1.3 feature. Do not unconditionally maximize high-margin inventory or change original goods prices. Investigate combos and feedback using the engine and test fixtures, not assumptions about UI labels.

Research findings and desired optimizations are advisory. Any formula intended for gameplay changes should have an exact config/code reference and test cases. Do not rely on earlier conversational numbers without checking them again.
