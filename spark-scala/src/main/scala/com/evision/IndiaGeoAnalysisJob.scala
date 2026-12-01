package com.evision

import org.apache.spark.sql.SparkSession
import org.apache.spark.sql.functions._
import org.apache.spark.sql.expressions.Window

/**
 * Stage 3: India Charging Network Geographic Coverage & Location Recommendation (Spark SQL).
 *
 * Processes 28,553 charging-station directory records from `data/raw/india_charging_stations.csv`.
 * Never fabricates demand/utilization metrics for India; uses genuine coordinates,
 * power capacities, spatial grid coverage gaps, and fast-DC charger deficits.
 */
object IndiaGeoAnalysisJob {

  def main(args: Array[String]): Unit = {
    val spark = SparkUtils.createSparkSession("EVision India Geo Analysis")
    try {
      run(spark)
    } finally {
      spark.stop()
    }
  }

  def run(spark: SparkSession): Unit = {
    val root = SparkUtils.projectRoot
    val csvPath = root.resolve("data").resolve("raw").resolve("india_charging_stations.csv")
    val outDir = root.resolve("outputs").resolve("india")

    println("[EVision] Loading India charging stations CSV...")
    val rawDF = spark.read
      .option("header", "true")
      .option("quote", "\"")
      .option("escape", "\"")
      .option("multiLine", "true")
      .option("mode", "PERMISSIVE")
      .csv(csvPath.toString)

    val rawCount = rawDF.count()

    val cleanAccessUdf = udf((raw: String) => {
      if (raw == null || raw.trim.isEmpty) "Unspecified"
      else {
        val t = raw.trim
        // Decode character-piped strings such as "P|u|b|l|i|c", while keeping "20|10" intact
        if (t.matches("^([^|]\\|)+[^|]$")) t.replace("|", "")
        else if (t == "10") "Code 10 (Public/App)"
        else if (t == "20") "Code 20 (Restricted)"
        else if (t == "20|10" || t == "10|20") "Mixed (10/20)"
        else t
      }
    })

    val normalized = rawDF
      .withColumn("name", coalesce(trim(col("name")), lit("Unnamed Station")))
      .withColumn("name", when(col("name") === "", lit("Unnamed Station")).otherwise(col("name")))
      .withColumn("operator", coalesce(trim(col("operator")), lit("Unknown")))
      .withColumn("operator", when(col("operator") === "", lit("Unknown")).otherwise(col("operator")))
      .withColumn("network", coalesce(trim(col("network")), lit("")))
      .withColumn("raw_state", coalesce(trim(col("state")), lit("Unknown")))
      .withColumn(
        "state",
        when(col("raw_state") === "" || col("raw_state").isNull, lit("Unknown"))
          .when(col("raw_state") === "Arunanchal Pradesh", lit("Arunachal Pradesh"))
          .when(col("raw_state") === "Tamilnadu", lit("Tamil Nadu"))
          .when(col("raw_state").isin("Dadara & Nagar Havelli", "Daman & Diu"), lit("Dadra and Nagar Haveli and Daman and Diu"))
          .when(col("raw_state") === "Andaman & Nicobar Island", lit("Andaman & Nicobar Islands"))
          .otherwise(col("raw_state"))
      )
      .withColumn("district", coalesce(trim(col("district")), lit("")))
      .withColumn("city", coalesce(trim(col("city")), lit("")))
      .withColumn("address", coalesce(trim(col("address")), lit("")))
      .withColumn("lat", expr("try_cast(lat as double)"))
      .withColumn("lng", expr("try_cast(lng as double)"))
      .withColumn("max_power_kw", expr("try_cast(max_power_kw as double)"))
      .withColumn("ac_points", expr("try_cast(ac_points as int)"))
      .withColumn("dc_points", expr("try_cast(dc_points as int)"))
      .withColumn("n_points", expr("try_cast(n_points as int)"))
      .withColumn("connectors", coalesce(trim(col("connectors")), lit("")))
      .withColumn("access_clean", cleanAccessUdf(col("access")))
      .filter(col("lat").isNotNull && col("lng").isNotNull)
      .filter(col("lat").between(6.0, 37.5) && col("lng").between(68.0, 97.5))
      .dropDuplicates(Seq("name", "address", "lat", "lng"))
      .withColumn(
        "power_tier",
        when(col("max_power_kw").isNull, lit("Unspecified"))
          .when(col("max_power_kw") > 60.0, lit("Ultra-Fast (>60 kW)"))
          .when(col("max_power_kw") >= 22.0, lit("Fast DC (22-60 kW)"))
          .otherwise(lit("Standard AC (<22 kW)"))
      )
      .withColumn("is_fast_dc", when(col("max_power_kw") >= 22.0, lit(1)).otherwise(lit(0)))
      .cache()

    val uniqueCount = normalized.count()
    println(f"[EVision] India stations raw: $rawCount%,d | Deduplicated valid stations: $uniqueCount%,d")

    // 1. Overview summary
    val overview = normalized
      .agg(
        count(lit(1)).alias("unique_stations"),
        countDistinct(when(col("state") =!= "Unknown", col("state"))).alias("states_covered"),
        countDistinct(when(col("city") =!= "", col("city"))).alias("cities_covered"),
        countDistinct(when(col("district") =!= "", col("district"))).alias("districts_covered"),
        countDistinct(when(col("operator") =!= "Unknown", col("operator"))).alias("operators_count"),
        sum(when(col("max_power_kw").isNotNull, 1).otherwise(0)).alias("stations_with_power_data"),
        sum("is_fast_dc").alias("fast_dc_stations"),
        sum(when(col("max_power_kw") > 60.0, 1).otherwise(0)).alias("ultra_fast_stations"),
        round(avg("max_power_kw"), 2).alias("avg_max_power_kw"),
        sum(coalesce(col("n_points"), lit(0))).alias("reported_charging_points")
      )
      .withColumn("raw_rows", lit(rawCount))
      .withColumn("exact_duplicates_removed", lit(rawCount - uniqueCount))
      .withColumn("fast_dc_share_of_known_pct", round(col("fast_dc_stations") * 100.0 / col("stations_with_power_data"), 2))

    SparkUtils.writeSingleJsonObject(overview, outDir.resolve("india_overview.json"))

    // 2. State-level coverage
    val stateTopOpWindow = Window.partitionBy("state").orderBy(desc("op_count"))
    val stateTopOp = normalized
      .filter(col("operator") =!= "Unknown")
      .groupBy("state", "operator")
      .agg(count(lit(1)).alias("op_count"))
      .withColumn("rn", row_number().over(stateTopOpWindow))
      .filter(col("rn") === 1)
      .select(col("state"), col("operator").alias("top_operator"))

    val stateStats = normalized
      .filter(col("state") =!= "Unknown")
      .withColumn("cell_key", concat(floor(col("lat") / 0.25), lit("_"), floor(col("lng") / 0.25)))
      .groupBy("state")
      .agg(
        count(lit(1)).alias("station_count"),
        countDistinct(when(col("city") =!= "", col("city"))).alias("unique_cities"),
        countDistinct(when(col("district") =!= "", col("district"))).alias("unique_districts"),
        countDistinct("cell_key").alias("active_grid_cells"),
        sum("is_fast_dc").alias("fast_dc_count"),
        sum(when(col("max_power_kw").isNotNull, 1).otherwise(0)).alias("power_known_count"),
        round(avg("max_power_kw"), 1).alias("avg_power_kw"),
        round(avg("lat"), 4).alias("centroid_lat"),
        round(avg("lng"), 4).alias("centroid_lng")
      )
      .join(stateTopOp, Seq("state"), "left")
      .withColumn("share_pct", round(col("station_count") * 100.0 / lit(uniqueCount.toDouble), 2))
      .withColumn(
        "fast_dc_pct",
        round(when(col("power_known_count") > 0, col("fast_dc_count") * 100.0 / col("power_known_count")).otherwise(0.0), 1)
      )
      .orderBy(desc("station_count"))

    SparkUtils.writeJsonArray(stateStats, outDir.resolve("india_states.json"))

    // 3. Operator breakdown (Top 20)
    val operatorStats = normalized
      .filter(col("operator") =!= "Unknown")
      .groupBy("operator")
      .agg(
        count(lit(1)).alias("station_count"),
        round(count(lit(1)) * 100.0 / lit(uniqueCount.toDouble), 2).alias("share_pct"),
        countDistinct(when(col("state") =!= "Unknown", col("state"))).alias("states_present"),
        sum("is_fast_dc").alias("fast_dc_count"),
        round(avg("max_power_kw"), 1).alias("avg_power_kw")
      )
      .orderBy(desc("station_count"))
      .limit(20)

    SparkUtils.writeJsonArray(operatorStats, outDir.resolve("india_operators.json"))

    // 4. Geographic Location Recommendations (2 Explainable Tracks)
    // Track A: Urban Hubs with significant EV presence (>=15 stations) but low DC fast-charger share (<35%)
    val cityHubs = normalized
      .filter(col("city") =!= "" && col("state") =!= "Unknown")
      .withColumn("micro_cell", concat(floor(col("lat") / 0.1), lit("_"), floor(col("lng") / 0.1)))
      .groupBy("state", "city")
      .agg(
        count(lit(1)).alias("existing_stations"),
        sum("is_fast_dc").alias("fast_dc_stations"),
        sum(when(col("max_power_kw").isNotNull, 1).otherwise(0)).alias("known_power_stations"),
        round(avg("max_power_kw"), 1).alias("avg_power_kw"),
        round(avg("lat"), 5).alias("lat"),
        round(avg("lng"), 5).alias("lng"),
        countDistinct("micro_cell").alias("grid_spread")
      )
      .filter(col("existing_stations") >= 15 && col("known_power_stations") >= 5)
      .withColumn("fast_dc_share_pct", round(col("fast_dc_stations") * 100.0 / col("known_power_stations"), 1))
      .filter(col("fast_dc_share_pct") < 40.0)
      .withColumn(
        "priority_score",
        round(
          least(
            lit(99.0),
            (lit(100.0) - col("fast_dc_share_pct")) * 0.45 +
            least(lit(35.0), log1p(col("existing_stations")) * 6.5) +
            least(lit(20.0), col("grid_spread") * 1.5)
          ),
          1
        )
      )
      .withColumn("neighbor_stations", col("existing_stations"))
      .withColumn("recommendation_type", lit("Fast-Charger Hub Expansion"))
      .withColumn(
        "rationale",
        concat(
          col("city"), lit(" has "), col("existing_stations"),
          lit(" mapped stations across "), col("grid_spread"),
          lit(" city zones, but only "), col("fast_dc_share_pct"),
          lit("% of power-reported chargers are >=22 kW DC fast chargers.")
        )
      )
      .select(
        col("city").alias("location_name"),
        col("state"),
        col("lat"),
        col("lng"),
        col("existing_stations"),
        col("fast_dc_stations"),
        col("fast_dc_share_pct"),
        col("neighbor_stations"),
        col("priority_score"),
        col("recommendation_type"),
        col("rationale")
      )
      .orderBy(desc("priority_score"))
      .limit(25)

    // Track B: Spatial Grid Coverage Gap Corridors (0.25 deg ~ 27km cells)
    // Sparse cells (1-3 stations, 0 fast DC) directly adjacent to dense EV corridors (>=20 neighbor stations)
    val cells = normalized
      .filter(col("state") =!= "Unknown")
      .withColumn("lat_idx", floor(col("lat") / 0.25).cast("int"))
      .withColumn("lng_idx", floor(col("lng") / 0.25).cast("int"))
      .groupBy("lat_idx", "lng_idx")
      .agg(
        count(lit(1)).alias("cell_stations"),
        sum("is_fast_dc").alias("cell_fast_dc"),
        round(avg("lat"), 5).alias("lat"),
        round(avg("lng"), 5).alias("lng"),
        first("state").alias("state"),
        first(when(col("city") =!= "", col("city")).when(col("district") =!= "", col("district")).otherwise(col("state"))).alias("area_label")
      )

    val c1 = cells.alias("c1")
    val c2 = cells.alias("c2")

    val gapCorridors = c1
      .filter(col("c1.cell_stations") <= 3 && col("c1.cell_fast_dc") === 0)
      .join(
        c2,
        abs(col("c1.lat_idx") - col("c2.lat_idx")) <= 1 &&
        abs(col("c1.lng_idx") - col("c2.lng_idx")) <= 1 &&
        !(col("c1.lat_idx") === col("c2.lat_idx") && col("c1.lng_idx") === col("c2.lng_idx")),
        "inner"
      )
      .groupBy(
        col("c1.lat_idx"),
        col("c1.lng_idx"),
        col("c1.area_label"),
        col("c1.state"),
        col("c1.lat"),
        col("c1.lng"),
        col("c1.cell_stations"),
        col("c1.cell_fast_dc")
      )
      .agg(sum(col("c2.cell_stations")).alias("neighbor_stations"))
      .filter(col("neighbor_stations") >= 20)
      .withColumn("fast_dc_share_pct", lit(0.0))
      .withColumn(
        "priority_score",
        round(
          least(
            lit(99.0),
            lit(45.0) +
            least(lit(40.0), log1p(col("neighbor_stations")) * 8.0) -
            (col("cell_stations") * 3.0)
          ),
          1
        )
      )
      .withColumn("recommendation_type", lit("Coverage Gap Corridor"))
      .withColumn(
        "location_name",
        concat(col("area_label"), lit(" Corridor"))
      )
      .withColumn(
        "rationale",
        concat(
          lit("27km grid cell near "), col("area_label"),
          lit(" has only "), col("cell_stations"),
          lit(" station(s) and 0 fast DC chargers, while adjacent grid cells hold "),
          col("neighbor_stations"), lit(" stations.")
        )
      )
      .select(
        col("location_name"),
        col("state"),
        col("lat"),
        col("lng"),
        col("cell_stations").alias("existing_stations"),
        col("cell_fast_dc").alias("fast_dc_stations"),
        col("fast_dc_share_pct"),
        col("neighbor_stations"),
        col("priority_score"),
        col("recommendation_type"),
        col("rationale")
      )
      .orderBy(desc("priority_score"))
      .limit(25)

    val rankWindow = Window.orderBy(desc("priority_score"), desc("neighbor_stations"))
    val combinedRecs = cityHubs.unionByName(gapCorridors)
      .withColumn("rank", row_number().over(rankWindow))
      .orderBy("rank")

    SparkUtils.writeJsonArray(combinedRecs, outDir.resolve("india_recommendations.json"))

    // 5. Compact station directory for interactive Leaflet map + FastAPI filtering
    val compactStations = normalized
      .select(
        col("name").alias("n"),
        col("operator").alias("o"),
        col("state").alias("s"),
        col("city").alias("c"),
        col("district").alias("d"),
        round(col("lat"), 5).alias("la"),
        round(col("lng"), 5).alias("ln"),
        col("max_power_kw").alias("p"),
        col("connectors").alias("cn"),
        col("access_clean").alias("ac"),
        col("power_tier").alias("pt")
      )

    SparkUtils.writeJsonArray(compactStations, outDir.resolve("india_stations_compact.json"))

    normalized.unpersist()
    println("[EVision] IndiaGeoAnalysisJob completed successfully.")
  }
}
