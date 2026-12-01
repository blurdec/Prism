import { ArrowUpRight, Coins, Crown, Gem, Mic, Radar, Shield, Signal, Trophy } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site-metadata";
import { readLeaderboard } from "@/lib/leaderboard/database";
import type { PublicServer } from "@/lib/leaderboard/selection";
import { rarityDetails } from "@/components/cards/catalog";
import styles from "./leaderboard.module.css";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "กระดานอันดับ",
  description: "ดูผู้นำด้านเครดิต เลเวล และกิจกรรมเสียง พร้อมการ์ด Legendary และ Prism Mythic ที่ค้นพบในเซิร์ฟเวอร์ Prism",
  path: "/leaderboard",
});

const number = new Intl.NumberFormat("th-TH");

function formatTotal(value: string) {
  return number.format(BigInt(value));
}

function ServerSelector({ servers, selected }: { servers: PublicServer[]; selected?: string }) {
  if (servers.length === 0) return null;

  return (
    <nav className={styles.selector} aria-label="เลือกเซิร์ฟเวอร์">
      <span><Radar size={15} aria-hidden="true" /> เลือกเซิร์ฟเวอร์</span>
      <ul>
        {servers.map(({ key, name }) => (
          <li key={key}>
            <Link href={`/leaderboard?server=${key}`} aria-current={key === selected ? "page" : undefined} prefetch={false}>
              {name}<ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function RankList({ rows, empty }: { rows: { name?: string; score: ReactNode }[]; empty: string }) {
  if (rows.length === 0) return <p className={styles.empty}>{empty}</p>;

  return (
    <ol className={styles.rankList} role="list">
      {rows.map(({ name, score }, index) => (
        <li key={index} data-first={index === 0 ? "true" : undefined}>
          <span className={styles.rank} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          <span className={styles.member}>{name ?? `ผู้เล่นอันดับ ${index + 1}`}</span>
          <span className={styles.score}>{score}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ server?: string | string[] }> }) {
  const { server } = await searchParams;
  const data = await readLeaderboard(server);
  const hasStandings = data.state === "preview" || data.state === "public";
  const isPreview = data.state === "preview" || (data.state === "invalid" && data.preview);
  const servers = "servers" in data ? data.servers : [];

  return (
    <main className={`page-shell ${styles.page}`}>
      <header className={styles.hero}>
        <div className={styles.intro}>
          <div className="eyebrow"><Trophy size={16} aria-hidden="true" /> Prism Leaderboard</div>
          <h1>กระดานอันดับ</h1>
          <p className="muted">ดูผู้นำด้านเครดิต เลเวล และกิจกรรมเสียง พร้อมการ์ดระดับสูงที่ค้นพบในแต่ละเซิร์ฟเวอร์</p>
          {isPreview && <span className={styles.previewBadge}>ข้อมูลจำลอง</span>}
        </div>
        <div className={styles.trophy} aria-hidden="true">
          <Trophy strokeWidth={1.2} />
        </div>
      </header>

      <ServerSelector servers={servers} selected={hasStandings ? data.server.key : undefined} />

      {hasStandings ? (
        <section className={styles.results} aria-labelledby="selected-server">
          <header className={styles.resultsHeader}>
            <h2 id="selected-server">{data.server.name}</h2>
            <p className="muted">
              {isPreview ? "อันดับจากข้อมูลตัวอย่าง" : "อันดับสาธารณะ แสดงผู้เล่นตามตำแหน่งโดยไม่เปิดเผยตัวตน"}
            </p>
          </header>
          <div className={styles.boards}>
            <section className={`panel ${styles.board}`} aria-labelledby="credit-ranks">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="cyan"><Coins size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="credit-ranks">ผู้นำด้านเครดิต</h3>
                  <p>ยอดเครดิตคงเหลือรวมกระเป๋าและธนาคาร</p>
                </div>
              </header>
              <RankList
                rows={data.standings.credits.map(({ name, credits }) => ({ name, score: <>{formatTotal(credits)} <small>เครดิต</small></> }))}
                empty="ยังไม่มีผู้เล่นที่มีเครดิตคงเหลือ"
              />
            </section>
            <section className={`panel ${styles.board}`} aria-labelledby="level-ranks">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="indigo"><Signal size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="level-ranks">ผู้นำด้านเลเวล</h3>
                  <p>เรียงตามเลเวล แล้วตาม XP เมื่อเลเวลเท่ากัน</p>
                </div>
              </header>
              <RankList
                rows={data.standings.levels.map(({ name, level, xp }) => ({ name, score: <><small>LV</small> {number.format(level)} <small className={styles.xp}>{formatTotal(xp)} XP</small></> }))}
                empty="ยังไม่มีข้อมูลเลเวลและ XP"
              />
            </section>
            <section className={`panel ${styles.board}`} aria-labelledby="voice-ranks">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="cyan"><Mic size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="voice-ranks">ผู้นำด้านกิจกรรมเสียง</h3>
                  <p>เรียงตามจำนวนนาทีสะสมในช่องเสียง</p>
                </div>
              </header>
              <RankList
                rows={data.standings.voice.map(({ name, minutes }) => ({ name, score: <>{formatTotal(minutes)} <small>นาที</small></> }))}
                empty="ยังไม่มีเวลาสะสมในช่องเสียง"
              />
            </section>
            <section className={`panel ${styles.board}`} aria-labelledby="card-discoveries">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="gold"><Gem size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="card-discoveries">การ์ดหายากที่ค้นพบ</h3>
                  <p>จำนวนการ์ด Legendary และ Prism Mythic ที่ได้รับในเซิร์ฟเวอร์</p>
                </div>
              </header>
              {data.standings.cards.length === 0 ? (
                <p className={styles.empty}>ยังไม่มีการค้นพบการ์ดระดับนี้</p>
              ) : (
                <ul className={styles.discoveries}>
                  {data.standings.cards.map(({ name, rarity, count }, index) => (
                    <li key={index} data-rarity={rarity}>
                      <Crown size={18} aria-hidden="true" />
                      <div>
                        <span>{rarityDetails[rarity].label}</span>
                        <strong>{name}</strong>
                      </div>
                      <span className={styles.copyCount}>{formatTotal(count)} <small>ใบ</small></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </section>
      ) : (
        <section className={`panel ${styles.notice}`} aria-labelledby="leaderboard-notice">
          <Shield size={24} aria-hidden="true" />
          <h2 id="leaderboard-notice">
            {data.state === "closed" ? "ยังไม่มีเซิร์ฟเวอร์ที่เปิดอันดับสาธารณะ"
              : data.state === "invalid" ? "เซิร์ฟเวอร์นี้ไม่พร้อมแสดงอันดับ"
                : "โหลดกระดานอันดับไม่ได้ในขณะนี้"}
          </h2>
          <p className="muted">
            {data.state === "closed" ? "กระดานอันดับแสดงข้อมูลเฉพาะเซิร์ฟเวอร์ที่อนุญาตให้เผยแพร่"
              : data.state === "invalid" ? "เลือกเซิร์ฟเวอร์จากรายการเพื่อดูอันดับที่เปิดให้เข้าชม"
                : "ลองเปิดกระดานอันดับอีกครั้ง"}
          </p>
          {data.state === "unavailable" && <a className="button" href="/leaderboard">โหลดอีกครั้ง</a>}
        </section>
      )}
    </main>
  );
}
