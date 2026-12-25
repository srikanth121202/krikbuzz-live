// every number "Ask the match" can use is calculated here, by code, not by AI
export function buildFacts(all: any[]) {
  const last = all.at(-1);
  const match = all.filter((b) => b.matchNo === last?.matchNo);
  const innings = [1, 2].filter((n) => match.some((b) => b.innings === n)).map((n) => {
    const list = match.filter((b) => b.innings === n);
    const bat: Record<string, any> = {};
    const bowl: Record<string, any> = {};
    let extras = 0;
    for (const b of list) {
      const p = (bat[b.batter] ??= { name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0, out: false });
      const q = (bowl[b.bowler] ??= { name: b.bowler, runsGiven: 0, wickets: 0, balls: 0 });
      p.runs += b.batRuns;
      q.runsGiven += b.batRuns + b.extras;
      extras += b.extras;
      if (!b.extras) { p.balls++; q.balls++; }
      if (b.batRuns === 4) p.fours++;
      if (b.batRuns === 6) p.sixes++;
      if (b.wicket) { p.out = true; q.wickets++; }
    }
    return { innings: n, team: n === 1 ? "India" : "Australia", ...list.at(-1).score, extras,
             batting: Object.values(bat), bowling: Object.values(bowl) };
  });
  const batters = innings.flatMap((i) => i.batting).sort((a, b) => b.runs - a.runs);
  const bowlers = innings.flatMap((i) => i.bowling).sort((a, b) => b.wickets - a.wickets || a.runsGiven - b.runsGiven);
  return { currentInnings: last?.innings, currentScore: last?.score, innings,
           topScorer: batters[0], topWicketTaker: bowlers[0] };
}
