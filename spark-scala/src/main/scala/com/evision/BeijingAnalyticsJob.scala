package com.evision

import org.apache.spark.sql.SparkSession
import org.apache.spark.sql.functions._
import org.apache.spark.storage.StorageLevel

/**
 * Stage 1: Beijing 2025 Charging Demand & Station Analytics (Spark SQL).
 *
 * Processes 8,544,695 raw charging transactions (January + July 2025) and
 * 8,553 station records from `data/processed/beijing_2025/`.
 */
object BeijingAnalyticsJob {

  def main(args: Array[String]): Unit = {
    val spark = SparkUtils.createSparkSession("EVision Beijing Analytics")
    try {
      run(spark)
    } finally {
      spark.stop()
    }
  }

  def run(spark: SparkSession): Unit = {
    val root = SparkUtils.projectRoot
    val dataDir = root.resolve("data").resolve("processed").resolve("beijing_2025")
    val outDir = root.resolve("outputs").resolve("beijing")

    println("[EVision] Loading Beijing 2025 Parquet datasets...")
    val janRaw = spark.read.parquet(dataDir.resolve("orders_2025-01_public.parquet").toString)
      .withColumn("month_tag", lit("2025-01"))
    val julRaw = spark.read.parquet(dataDir.resolve("orders_2025-07_public.parquet").toString)
      .withColumn("month_tag", lit("2025-07"))
    val stationsRaw = spark.read.parquet(dataDir.resolve("stations_public.parquet").toString)

    val janRawCount = janRaw.count()
    val julRawCount = julRaw.count()
    val rawTotalCount = janRawCount + julRawCount
    val totalStationsCount = stationsRaw.count()

    val allOrdersRaw = janRaw.unionByName(julRaw)

    // Cleaning rules:
    // 1. Keep positive energy sessions <= 500 kWh (removes 0 kWh failed attempts
    //    and rare meter-corruption spikes such as 328,047 kWh in Jan 2025).
    // 2. Keep positive durations up to 24 hours (1440 min).
    // 3. Map Chinese equipment labels to readable English categories.
    val cleanedOrders = allOrdersRaw
      .filter(
        col("total_elec_kwh").isNotNull &&
        col("total_elec_kwh") > 0.0 &&
        col("total_elec_kwh") <= 500.0 &&
        col("duration_min").isNotNull &&
        col("duration_min") > 0.0 &&
        col("duration_min") <= 1440.0 &&
        col("charge_start_time").isNotNull
      )
      .withColumn(
        "equipment_type",
        when(col("equipment_classification") === "直流设备", lit("DC Fast"))
          .when(col("equipment_classification") === "交流设备", lit("AC Slow"))
          .otherwise(lit("Unknown"))
      )
      .withColumn("hour_of_day", hour(col("charge_start_time")))
      .withColumn("day_of_week", dayofweek(col("charge_start_time"))) // 1=Sun, 7=Sat
      .withColumn("is_weekend", col("day_of_week").isin(1, 7))
      .select(
        "month_tag",
        "transaction_date",
        "station_id",
        "equipment_type",
        "rated_gun_power_kw",
        "duration_min",
        "total_elec_kwh",
        "total_elec_fee",
        "total_service_fee",
        "total_fee",
        "hour_of_day",
        "day_of_week",
        "is_weekend"
      )
      .persist(StorageLevel.MEMORY_AND_DISK)

    val cleanedCount = cleanedOrders.count()
    val janCleanCount = cleanedOrders.filter(col("month_tag") === "2025-01").count()
    val julCleanCount = cleanedOrders.filter(col("month_tag") === "2025-07").count()
    val removedCount = rawTotalCount - cleanedCount

    println(f"[EVision] Raw transactions: $rawTotalCount%,d | Cleaned: $cleanedCount%,d | Filtered outliers/zeros: $removedCount%,d")

    // 1. Hourly demand (ALL, 2025-01, 2025-07)
    val hourlyByMonth = cleanedOrders
      .groupBy(col("month_tag"), col("hour_of_day").alias("hour"))
      .agg(
        count(lit(1)).alias("session_count"),
        round(count(lit(1)) / countDistinct(col("transaction_date")), 2).alias("avg_daily_sessions_in_hour"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("total_elec_kwh"), 2).alias("avg_kwh_per_session"),
        round(avg("duration_min"), 2).alias("avg_duration_min"),
        round(avg("rated_gun_power_kw"), 2).alias("avg_power_kw"),
        sum(when(col("equipment_type") === "DC Fast", 1).otherwise(0)).alias("dc_sessions"),
        sum(when(col("equipment_type") === "AC Slow", 1).otherwise(0)).alias("ac_sessions")
      )

    val hourlyAll = cleanedOrders
      .withColumn("month_tag", lit("ALL"))
      .groupBy(col("month_tag"), col("hour_of_day").alias("hour"))
      .agg(
        count(lit(1)).alias("session_count"),
        round(count(lit(1)) / countDistinct(col("transaction_date")), 2).alias("avg_daily_sessions_in_hour"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("total_elec_kwh"), 2).alias("avg_kwh_per_session"),
        round(avg("duration_min"), 2).alias("avg_duration_min"),
        round(avg("rated_gun_power_kw"), 2).alias("avg_power_kw"),
        sum(when(col("equipment_type") === "DC Fast", 1).otherwise(0)).alias("dc_sessions"),
        sum(when(col("equipment_type") === "AC Slow", 1).otherwise(0)).alias("ac_sessions")
      )

    val hourlyCombined = hourlyAll.unionByName(hourlyByMonth).orderBy("month_tag", "hour")
    SparkUtils.writeJsonArray(hourlyCombined, outDir.resolve("hourly_demand.json"))

    // 2. Weekday vs Weekend hourly pattern
    val weekdayWeekendHourly = cleanedOrders
      .withColumn("day_type", when(col("is_weekend"), lit("Weekend")).otherwise(lit("Weekday")))
      .groupBy(col("day_type"), col("hour_of_day").alias("hour"))
      .agg(
        count(lit(1)).alias("session_count"),
        round(count(lit(1)) / countDistinct(col("transaction_date")), 2).alias("avg_sessions_per_day_hour"),
        round(sum("total_elec_kwh") / countDistinct(col("transaction_date")), 2).alias("avg_kwh_per_day_hour"),
        round(avg("duration_min"), 2).alias("avg_duration_min")
      )
      .orderBy("day_type", "hour")
    SparkUtils.writeJsonArray(weekdayWeekendHourly, outDir.resolve("hourly_weekday_weekend.json"))

    // 3. Daily demand (62 days across Jan & Jul 2025)
    val dailyDemand = cleanedOrders
      .groupBy(col("transaction_date").cast("string").alias("date"), col("month_tag"), col("is_weekend"))
      .agg(
        first(date_format(col("transaction_date"), "EEE")).alias("day_name"),
        count(lit(1)).alias("session_count"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("total_elec_kwh"), 2).alias("avg_kwh_per_session"),
        round(avg("duration_min"), 2).alias("avg_duration_min"),
        round(sum("total_fee"), 2).alias("total_revenue_cny"),
        countDistinct("station_id").alias("active_stations")
      )
      .orderBy("date")
    SparkUtils.writeJsonArray(dailyDemand, outDir.resolve("daily_demand.json"))

    // 4. Equipment breakdown
    val equipmentStats = cleanedOrders
      .groupBy(col("equipment_type"))
      .agg(
        count(lit(1)).alias("session_count"),
        round(count(lit(1)) * 100.0 / lit(cleanedCount.toDouble), 2).alias("share_pct"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("total_elec_kwh"), 2).alias("avg_kwh_per_session"),
        round(avg("duration_min"), 2).alias("avg_duration_min"),
        round(avg("rated_gun_power_kw"), 2).alias("avg_power_kw"),
        round(sum("total_fee"), 2).alias("total_revenue_cny")
      )
      .orderBy(desc("session_count"))
    SparkUtils.writeJsonArray(equipmentStats, outDir.resolve("equipment_breakdown.json"))

    // 5. Overview summary
    val peakRow = hourlyAll.orderBy(desc("session_count")).select("hour", "session_count").head()
    val peakHour = peakRow.getInt(0)
    val peakHourSessions = peakRow.getLong(1)

    val dcSessions = cleanedOrders.filter(col("equipment_type") === "DC Fast").count()
    val acSessions = cleanedOrders.filter(col("equipment_type") === "AC Slow").count()

    val overviewAgg = cleanedOrders
      .agg(
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("total_elec_kwh"), 2).alias("avg_kwh_per_session"),
        round(avg("duration_min"), 2).alias("avg_duration_min"),
        round(sum("total_fee"), 2).alias("total_revenue_cny"),
        countDistinct("station_id").alias("active_stations")
      )
      .withColumn("raw_transactions", lit(rawTotalCount))
      .withColumn("cleaned_transactions", lit(cleanedCount))
      .withColumn("filtered_out_transactions", lit(removedCount))
      .withColumn("jan_raw_transactions", lit(janRawCount))
      .withColumn("jul_raw_transactions", lit(julRawCount))
      .withColumn("jan_cleaned_transactions", lit(janCleanCount))
      .withColumn("jul_cleaned_transactions", lit(julCleanCount))
      .withColumn("total_stations_catalog", lit(totalStationsCount))
      .withColumn("peak_hour", lit(peakHour))
      .withColumn("peak_hour_sessions", lit(peakHourSessions))
      .withColumn("dc_sessions", lit(dcSessions))
      .withColumn("ac_sessions", lit(acSessions))
      .withColumn("dc_share_pct", round(lit(dcSessions * 100.0 / cleanedCount), 2))
      .withColumn("ac_share_pct", round(lit(acSessions * 100.0 / cleanedCount), 2))

    SparkUtils.writeSingleJsonObject(overviewAgg, outDir.resolve("overview_summary.json"))

    // 6. Station-level analysis (join cleaned orders with stations_public)
    val stationsEnriched = stationsRaw
      .withColumn(
        "site_type_en",
        when(col("construction_site").isin("居住区", "居民区"), lit("Residential Area"))
          .when(col("construction_site") === "公共机构", lit("Public Institution"))
          .when(col("construction_site") === "企事业单位", lit("Enterprise / Workplace"))
          .when(col("construction_site") === "大型建筑配建停车场", lit("Commercial Building Parking"))
          .when(col("construction_site") === "写字楼", lit("Office Building"))
          .when(col("construction_site") === "工业园区", lit("Industrial Park"))
          .when(col("construction_site") === "交通枢纽", lit("Transit Hub"))
          .when(col("construction_site") === "大型文体设施", lit("Cultural & Sports Venue"))
          .when(col("construction_site") === "路边停车位", lit("Roadside Parking"))
          .when(col("construction_site") === "城际高速服务区", lit("Highway Service Area"))
          .when(col("construction_site") === "城市绿地", lit("Urban Park / Green Space"))
          .when(col("construction_site") === "风景区", lit("Scenic Area"))
          .when(col("construction_site") === "出租车", lit("Taxi Fleet Depot"))
          .when(col("construction_site") === "公交场站", lit("Bus Depot"))
          .when(col("construction_site") === "加油加气站", lit("Fuel Station"))
          .otherwise(lit("Other / General Public"))
      )

    val stationOrdersAgg = cleanedOrders
      .groupBy("station_id")
      .agg(
        count(lit(1)).alias("total_sessions"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("total_elec_kwh"), 2).alias("avg_kwh_per_session"),
        round(avg("duration_min"), 2).alias("avg_duration_min"),
        round(sum("total_fee"), 2).alias("total_revenue_cny")
      )

    val joinedStations = stationsEnriched
      .join(stationOrdersAgg, Seq("station_id"), "left")
      .na.fill(0L, Seq("total_sessions"))
      .na.fill(0.0, Seq("total_elec_kwh", "avg_kwh_per_session", "avg_duration_min", "total_revenue_cny"))

    val siteTypeSummary = joinedStations
      .groupBy("site_type_en")
      .agg(
        count(lit(1)).alias("station_count"),
        round(sum("station_total_power_kw"), 1).alias("total_power_kw"),
        sum("charging_gun_num").cast("long").alias("total_guns"),
        sum("dc_charging_gun_num").cast("long").alias("total_dc_guns"),
        sum("ac_charging_gun_num").cast("long").alias("total_ac_guns"),
        sum("total_sessions").alias("total_sessions"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(sum("total_sessions") / count(lit(1)), 1).alias("avg_sessions_per_station"),
        round(when(sum("total_sessions") > 0, sum("total_elec_kwh") / sum("total_sessions")).otherwise(0.0), 2).alias("avg_kwh_per_session")
      )
      .orderBy(desc("total_sessions"))
    SparkUtils.writeJsonArray(siteTypeSummary, outDir.resolve("station_site_types.json"))

    val topStations = joinedStations
      .filter(col("total_sessions") > 0)
      .withColumn(
        "kwh_per_kw_capacity",
        round(when(col("station_total_power_kw") > 0, col("total_elec_kwh") / col("station_total_power_kw")).otherwise(0.0), 2)
      )
      .select(
        "station_id",
        "site_type_en",
        "geocoding",
        "station_total_power_kw",
        "piles_num",
        "charging_gun_num",
        "dc_charging_gun_num",
        "ac_charging_gun_num",
        "total_sessions",
        "total_elec_kwh",
        "avg_kwh_per_session",
        "avg_duration_min",
        "total_revenue_cny",
        "kwh_per_kw_capacity"
      )
      .orderBy(desc("total_sessions"))
      .limit(50)
    SparkUtils.writeJsonArray(topStations, outDir.resolve("top_stations.json"))

    val powerTiers = joinedStations
      .withColumn(
        "power_tier",
        when(col("station_total_power_kw") < 50, lit("Small (<50 kW)"))
          .when(col("station_total_power_kw") < 200, lit("Medium (50-200 kW)"))
          .when(col("station_total_power_kw") < 500, lit("Large (200-500 kW)"))
          .when(col("station_total_power_kw") < 1000, lit("High-Capacity (500-1000 kW)"))
          .otherwise(lit("Super Hub (1000+ kW)"))
      )
      .groupBy("power_tier")
      .agg(
        count(lit(1)).alias("station_count"),
        sum("total_sessions").alias("total_sessions"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("station_total_power_kw"), 1).alias("avg_station_power_kw"),
        round(sum("total_sessions") / count(lit(1)), 1).alias("avg_sessions_per_station")
      )
      .orderBy(desc("avg_station_power_kw"))
    SparkUtils.writeJsonArray(powerTiers, outDir.resolve("station_power_tiers.json"))

    cleanedOrders.unpersist()
    println("[EVision] BeijingAnalyticsJob completed successfully.")
  }
}
