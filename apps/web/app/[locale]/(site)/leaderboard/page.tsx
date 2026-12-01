import { ArrowUpRight, Coins, Crown, Gem, Mic, Radar, Shield, Signal, Trophy } from "lucide-react";
import Link from "@/components/i18n/link";
import { getLocale, localize, type Locale } from "@/lib/i18n";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site-metadata";
import { readLeaderboard } from "@/lib/leaderboard/database";
import type { PublicServer } from "@/lib/leaderboard/selection";
import { rarityDetails } from "@/components/cards/catalog";
import styles from "./leaderboard.module.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await getLocale(params);
  return pageMetadata({
    title: localize(locale, "กระดานอันดับ", "Leaderboard"),
    description: localize(locale, "ดูผู้นำด้านเครดิต เลเวล และกิจกรรมเสียง พร้อมการ์ด Legendary และ Prism Mythic ที่ค้นพบในเซิร์ฟเวอร์ Prism", "Compare credit, level, and voice rankings and see Legendary and Prism Mythic cards discovered in Prism servers."),
    path: "/leaderboard", locale,
  });
}

function ServerSelector({ servers, selected, locale }: { servers: PublicServer[]; selected?: string; locale: Locale }) {
  if (servers.length === 0) return null;
  const label = localize(locale, "เลือกเซิร์ฟเวอร์", "Choose a server");

  return (
    <nav className={styles.selector} aria-label={label}>
      <span><Radar size={15} aria-hidden="true" /> {label}</span>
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

function RankList({ rows, empty, locale }: { rows: { name?: string; score: ReactNode }[]; empty: string; locale: Locale }) {
  if (rows.length === 0) return <p className={styles.empty}>{empty}</p>;

  return (
    <ol className={styles.rankList} role="list">
      {rows.map(({ name, score }, index) => (
        <li key={index} data-first={index === 0 ? "true" : undefined}>
          <span className={styles.rank} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          <span className={styles.member}>{name ?? localize(locale, `ผู้เล่นอันดับ ${index + 1}`, `Player ranked ${index + 1}`)}</span>
          <span className={styles.score}>{score}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function LeaderboardPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ server?: string | string[] }> }) {
  const [locale, { server }] = await Promise.all([getLocale(params), searchParams]);
  const t = (th: string, en: string) => localize(locale, th, en);
  const number = new Intl.NumberFormat(locale);
  const formatTotal = (value: string) => number.format(BigInt(value));
  const data = await readLeaderboard(server);
  const hasStandings = data.state === "preview" || data.state === "public";
  const isPreview = data.state === "preview" || (data.state === "invalid" && data.preview);
  const servers = "servers" in data ? data.servers : [];

  return (
    <main className={`page-shell ${styles.page}`}>
      <header className={styles.hero}>
        <div className={styles.intro}>
          <div className="eyebrow"><Trophy size={16} aria-hidden="true" /> {t("อันดับของ Prism", "Prism leaderboard")}</div>
          <h1>{t("กระดานอันดับ", "Leaderboard")}</h1>
          <p className="muted">{t("ดูผู้นำด้านเครดิต เลเวล และกิจกรรมเสียง พร้อมการ์ดระดับสูงที่ค้นพบในแต่ละเซิร์ฟเวอร์", "See who leads in credits, levels, and voice activity, and discover which rare cards have appeared in each server.")}</p>
          {isPreview && <span className={styles.previewBadge}>{t("ข้อมูลจำลอง", "Sample data")}</span>}
        </div>
        <div className={styles.trophy} aria-hidden="true">
          <Trophy strokeWidth={1.2} />
        </div>
      </header>

      <ServerSelector locale={locale} servers={servers} selected={hasStandings ? data.server.key : undefined} />

      {hasStandings ? (
        <section className={styles.results} aria-labelledby="selected-server">
          <header className={styles.resultsHeader}>
            <h2 id="selected-server">{data.server.name}</h2>
            <p className="muted">
              {isPreview ? t("อันดับจากข้อมูลตัวอย่าง", "Rankings from sample data") : t("อันดับสาธารณะ แสดงผู้เล่นตามตำแหน่งโดยไม่เปิดเผยตัวตน", "Public rankings show placements without revealing player identities.")}
            </p>
          </header>
          <div className={styles.boards}>
            <section className={`panel ${styles.board}`} aria-labelledby="credit-ranks">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="cyan"><Coins size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="credit-ranks">{t("ผู้นำด้านเครดิต", "Top credit balances")}</h3>
                  <p>{t("ยอดเครดิตคงเหลือรวมกระเป๋าและธนาคาร", "Total credit balance across wallets and banks.")}</p>
                </div>
              </header>
              <RankList
                locale={locale}
                rows={data.standings.credits.map(({ name, credits }) => ({ name, score: <>{formatTotal(credits)} <small>{t("เครดิต", "credits")}</small></> }))}
                empty={t("ยังไม่มีผู้เล่นที่มีเครดิตคงเหลือ", "No players have a credit balance yet.")}
              />
            </section>
            <section className={`panel ${styles.board}`} aria-labelledby="level-ranks">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="indigo"><Signal size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="level-ranks">{t("ผู้นำด้านเลเวล", "Highest levels")}</h3>
                  <p>{t("เรียงตามเลเวล แล้วตาม XP เมื่อเลเวลเท่ากัน", "Ranked by level, with XP as the tiebreaker.")}</p>
                </div>
              </header>
              <RankList
                locale={locale}
                rows={data.standings.levels.map(({ name, level, xp }) => ({ name, score: <><small>LV</small> {number.format(level)} <small className={styles.xp}>{formatTotal(xp)} XP</small></> }))}
                empty={t("ยังไม่มีข้อมูลเลเวลและ XP", "No level or XP data yet.")}
              />
            </section>
            <section className={`panel ${styles.board}`} aria-labelledby="voice-ranks">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="cyan"><Mic size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="voice-ranks">{t("ผู้นำด้านกิจกรรมเสียง", "Most voice activity")}</h3>
                  <p>{t("เรียงตามจำนวนนาทีสะสมในช่องเสียง", "Ranked by total minutes in voice channels.")}</p>
                </div>
              </header>
              <RankList
                locale={locale}
                rows={data.standings.voice.map(({ name, minutes }) => ({ name, score: <>{formatTotal(minutes)} <small>{t("นาที", "min")}</small></> }))}
                empty={t("ยังไม่มีเวลาสะสมในช่องเสียง", "No time in voice channels recorded yet.")}
              />
            </section>
            <section className={`panel ${styles.board}`} aria-labelledby="card-discoveries">
              <header className={styles.boardHeader}>
                <span className={styles.boardIcon} data-tone="gold"><Gem size={20} aria-hidden="true" /></span>
                <div>
                  <h3 id="card-discoveries">{t("การ์ดหายากที่ค้นพบ", "Rare cards discovered")}</h3>
                  <p>{t("จำนวนการ์ด Legendary และ Prism Mythic ที่ได้รับในเซิร์ฟเวอร์", "Legendary and Prism Mythic cards acquired in this server.")}</p>
                </div>
              </header>
              {data.standings.cards.length === 0 ? (
                <p className={styles.empty}>{t("ยังไม่มีการค้นพบการ์ดระดับนี้", "No cards at these rarities have been found yet.")}</p>
              ) : (
                <ul className={styles.discoveries}>
                  {data.standings.cards.map(({ name, rarity, count }, index) => (
                    <li key={index} data-rarity={rarity}>
                      <Crown size={18} aria-hidden="true" />
                      <div>
                        <span>{rarityDetails[rarity].label}</span>
                        <strong>{name}</strong>
                      </div>
                      <span className={styles.copyCount}>{formatTotal(count)} <small>{t("ใบ", count === "1" ? "copy" : "copies")}</small></span>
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
            {data.state === "closed" ? t("ยังไม่มีเซิร์ฟเวอร์ที่เปิดอันดับสาธารณะ", "No servers publish rankings yet")
              : data.state === "invalid" ? t("เซิร์ฟเวอร์นี้ไม่พร้อมแสดงอันดับ", "This server’s rankings are unavailable")
                : t("โหลดกระดานอันดับไม่ได้ในขณะนี้", "The leaderboard is temporarily unavailable")}
          </h2>
          <p className="muted">
            {data.state === "closed" ? t("กระดานอันดับแสดงข้อมูลเฉพาะเซิร์ฟเวอร์ที่อนุญาตให้เผยแพร่", "Rankings are shown only for servers that opt in.")
              : data.state === "invalid" ? t("เลือกเซิร์ฟเวอร์จากรายการเพื่อดูอันดับที่เปิดให้เข้าชม", "Choose a server from the list to see its public rankings.")
                : t("ลองเปิดกระดานอันดับอีกครั้ง", "Try loading the leaderboard again.")}
          </p>
          {data.state === "unavailable" && <Link className="button" href="/leaderboard">{t("โหลดอีกครั้ง", "Reload")}</Link>}
        </section>
      )}
    </main>
  );
}
