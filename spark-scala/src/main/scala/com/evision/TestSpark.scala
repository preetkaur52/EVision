package com.evision

import org.apache.spark.sql.SparkSession

/**
 * First milestone check for EVision.
 *
 * Proves that this machine can start a local Spark session,
 * build a small in-memory DataFrame, and shut Spark down cleanly.
 */
object TestSpark {

  def main(args: Array[String]): Unit = {
    val spark = SparkSession.builder()
      .appName("EVision Spark Test")
      .master("local[*]")
      .config("spark.ui.enabled", "false")
      // Keep the driver on localhost. Otherwise Windows advertises the LAN
      // address while Spark is only listening on 127.0.0.1, and local tasks fail.
      .config("spark.driver.host", "127.0.0.1")
      .config("spark.driver.bindAddress", "127.0.0.1")
      .getOrCreate()

    try {
      spark.sparkContext.setLogLevel("WARN")

      import spark.implicits._

      val sessions = Seq(
        ("Caltech", "site-01", 12),
        ("JPL", "site-02", 8),
        ("Office", "site-03", 5)
      ).toDF("site_name", "site_id", "session_count")

      println("EVision sample charging-site DataFrame:")
      sessions.show(truncate = false)

      val totalSessions = sessions.agg(Map("session_count" -> "sum")).head().getLong(0)
      println(s"EVision Spark test succeeded. Total sample sessions: $totalSessions")
      println(s"Spark version: ${spark.version}")
    } finally {
      spark.stop()
    }
  }
}
