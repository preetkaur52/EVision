package com.evision

import org.apache.spark.ml.evaluation.RegressionEvaluator
import org.apache.spark.ml.feature.VectorAssembler
import org.apache.spark.ml.regression.{GBTRegressor, LinearRegression, RandomForestRegressor}
import org.apache.spark.sql.{DataFrame, SparkSession}
import org.apache.spark.sql.expressions.Window
import org.apache.spark.sql.functions._
import java.time.LocalDate
import scala.util.Try

/**
 * Stage 2: Hourly EV Charging Demand Prediction using Spark MLlib.
 *
 * Aggregates cleaned Beijing 2025 sessions into hourly time-series buckets
 * (Jan 1-31 & Jul 1-31, 2025), engineers cyclical time and lag features,
 * trains Linear Regression, Random Forest, and GBT Regressors on days 2-24,
 * and evaluates strictly on the held-out final week (days 25-31) of both months.
 */
object DemandPredictionJob {

  val FeatureCols: Array[String] = Array(
    "hour_d",
    "hour_sin",
    "hour_cos",
    "day_of_week_d",
    "is_weekend_d",
    "is_july",
    "lag_1h",
    "lag_24h",
    "rolling_3h_avg"
  )

  def main(args: Array[String]): Unit = {
    val spark = SparkUtils.createSparkSession("EVision MLlib Demand Prediction")
    try {
      run(spark)
    } finally {
      spark.stop()
    }
  }

  def run(spark: SparkSession): Unit = {
    import spark.implicits._

    val root = SparkUtils.projectRoot
    val dataDir = root.resolve("data").resolve("processed").resolve("beijing_2025")
    val outDir = root.resolve("outputs").resolve("ml")
    val modelsDir = root.resolve("models")

    println("[EVision] Building hourly time-series for MLlib training...")
    val jan = spark.read.parquet(dataDir.resolve("orders_2025-01_public.parquet").toString)
      .withColumn("month_num", lit(1))
    val jul = spark.read.parquet(dataDir.resolve("orders_2025-07_public.parquet").toString)
      .withColumn("month_num", lit(7))

    val cleaned = jan.unionByName(jul)
      .filter(
        col("total_elec_kwh").isNotNull &&
        col("total_elec_kwh") > 0.0 &&
        col("total_elec_kwh") <= 500.0 &&
        col("duration_min").isNotNull &&
        col("duration_min") > 0.0 &&
        col("duration_min") <= 1440.0 &&
        col("charge_start_time").isNotNull
      )
      .withColumn("event_date", to_date(col("charge_start_time")))
      .withColumn("hour_of_day", hour(col("charge_start_time")))
      .filter(
        (col("event_date") >= lit("2025-01-01") && col("event_date") <= lit("2025-01-31")) ||
        (col("event_date") >= lit("2025-07-01") && col("event_date") <= lit("2025-07-31"))
      )

    // Complete 62 days x 24 hours calendar grid (1,488 hourly buckets)
    val janDates = (1 to 31).map(d => (1, LocalDate.of(2025, 1, d).toString))
    val julDates = (1 to 31).map(d => (7, LocalDate.of(2025, 7, d).toString))
    val allHours = for {
      (m, dt) <- janDates ++ julDates
      h <- 0 to 23
    } yield (m, dt, h)

    val gridDF = allHours.toDF("month_num", "date_str", "hour_of_day")
      .withColumn("event_date", to_date(col("date_str")))

    val hourlyAgg = cleaned
      .groupBy("month_num", "event_date", "hour_of_day")
      .agg(
        count(lit(1)).cast("double").alias("session_count"),
        round(sum("total_elec_kwh"), 2).alias("total_elec_kwh"),
        round(avg("total_elec_kwh"), 2).alias("avg_kwh_per_session")
      )

    val fullSeries = gridDF
      .join(hourlyAgg, Seq("month_num", "event_date", "hour_of_day"), "left")
      .na.fill(0.0, Seq("session_count", "total_elec_kwh", "avg_kwh_per_session"))

    val w = Window.partitionBy("month_num").orderBy("event_date", "hour_of_day")

    val featuredDF = fullSeries
      .withColumn("day_of_month", dayofmonth(col("event_date")))
      .withColumn("day_of_week", dayofweek(col("event_date"))) // 1=Sun .. 7=Sat
      .withColumn("day_name", date_format(col("event_date"), "EEE"))
      .withColumn("is_weekend", when(col("day_of_week").isin(1, 7), 1).otherwise(0))
      .withColumn("hour_d", col("hour_of_day").cast("double"))
      .withColumn("hour_sin", sin(lit(2.0 * math.Pi) * col("hour_d") / lit(24.0)))
      .withColumn("hour_cos", cos(lit(2.0 * math.Pi) * col("hour_d") / lit(24.0)))
      .withColumn("day_of_week_d", col("day_of_week").cast("double"))
      .withColumn("is_weekend_d", col("is_weekend").cast("double"))
      .withColumn("is_july", when(col("month_num") === 7, 1.0).otherwise(0.0))
      .withColumn("lag_1h", lag("session_count", 1).over(w))
      .withColumn("lag_2h", lag("session_count", 2).over(w))
      .withColumn("lag_3h", lag("session_count", 3).over(w))
      .withColumn("lag_24h", lag("session_count", 24).over(w))
      .withColumn("rolling_3h_avg", (col("lag_1h") + col("lag_2h") + col("lag_3h")) / lit(3.0))
      .filter(col("lag_24h").isNotNull && col("rolling_3h_avg").isNotNull)
      .withColumn("label", col("session_count"))

    val assembler = new VectorAssembler()
      .setInputCols(FeatureCols)
      .setOutputCol("features")
      .setHandleInvalid("skip")

    val mlData = assembler.transform(featuredDF).cache()

    // Strict chronological train/test split within each month:
    // Train: days 2..24 (1,104 hours), Test: days 25..31 (336 hours)
    val trainDF = mlData.filter(col("day_of_month") <= 24).cache()
    val testDF = mlData.filter(col("day_of_month") >= 25).cache()

    val trainCount = trainDF.count()
    val testCount = testDF.count()
    println(s"[EVision] MLlib Train hours: $trainCount | Held-out Test hours: $testCount")

    // Train 3 Spark MLlib regression models
    val lr = new LinearRegression()
      .setFeaturesCol("features")
      .setLabelCol("label")
      .setPredictionCol("lr_pred")
      .setMaxIter(100)
      .setRegParam(0.1)
    val lrModel = lr.fit(trainDF)

    val rf = new RandomForestRegressor()
      .setFeaturesCol("features")
      .setLabelCol("label")
      .setPredictionCol("rf_pred")
      .setNumTrees(80)
      .setMaxDepth(8)
      .setSeed(42L)
    val rfModel = rf.fit(trainDF)

    val gbt = new GBTRegressor()
      .setFeaturesCol("features")
      .setLabelCol("label")
      .setPredictionCol("gbt_pred")
      .setMaxIter(60)
      .setMaxDepth(5)
      .setStepSize(0.1)
      .setSeed(42L)
    val gbtModel = gbt.fit(trainDF)

    // Chain predictions onto testDF and full mlData
    val testPred1 = lrModel.transform(testDF)
    val testPred2 = rfModel.transform(testPred1)
    val testPredictions = gbtModel.transform(testPred2)
      .withColumn("lr_pred", round(greatest(lit(0.0), col("lr_pred")), 1))
      .withColumn("rf_pred", round(greatest(lit(0.0), col("rf_pred")), 1))
      .withColumn("gbt_pred", round(greatest(lit(0.0), col("gbt_pred")), 1))
      .cache()

    def evalModel(df: DataFrame, predCol: String): (Double, Double, Double, Double) = {
      val rmseEval = new RegressionEvaluator().setLabelCol("label").setPredictionCol(predCol).setMetricName("rmse")
      val maeEval = new RegressionEvaluator().setLabelCol("label").setPredictionCol(predCol).setMetricName("mae")
      val r2Eval = new RegressionEvaluator().setLabelCol("label").setPredictionCol(predCol).setMetricName("r2")
      val mapeVal = df
        .filter(col("label") > 0)
        .select(avg(abs(col("label") - col(predCol)) / col("label")) * 100.0)
        .head().getDouble(0)
      (
        BigDecimal(rmseEval.evaluate(df)).setScale(2, BigDecimal.RoundingMode.HALF_UP).toDouble,
        BigDecimal(maeEval.evaluate(df)).setScale(2, BigDecimal.RoundingMode.HALF_UP).toDouble,
        BigDecimal(r2Eval.evaluate(df)).setScale(4, BigDecimal.RoundingMode.HALF_UP).toDouble,
        BigDecimal(mapeVal).setScale(2, BigDecimal.RoundingMode.HALF_UP).toDouble
      )
    }

    val (lrRmse, lrMae, lrR2, lrMape) = evalModel(testPredictions, "lr_pred")
    val (rfRmse, rfMae, rfR2, rfMape) = evalModel(testPredictions, "rf_pred")
    val (gbtRmse, gbtMae, gbtR2, gbtMape) = evalModel(testPredictions, "gbt_pred")

    val bestPredCol = Seq(
      ("lr_pred", lrRmse),
      ("rf_pred", rfRmse),
      ("gbt_pred", gbtRmse)
    ).minBy(_._2)._1

    val (janBestRmse, janBestMae, janBestR2, janBestMape) =
      evalModel(testPredictions.filter(col("month_num") === 1), bestPredCol)
    val (julBestRmse, julBestMae, julBestR2, julBestMape) =
      evalModel(testPredictions.filter(col("month_num") === 7), bestPredCol)

    println(f"[EVision] LinearRegression -> RMSE=$lrRmse, MAE=$lrMae, R2=$lrR2, MAPE=$lrMape%%")
    println(f"[EVision] RandomForest     -> RMSE=$rfRmse, MAE=$rfMae, R2=$rfR2, MAPE=$rfMape%%")
    println(f"[EVision] GBTRegressor     -> RMSE=$gbtRmse, MAE=$gbtMae, R2=$gbtR2, MAPE=$gbtMape%%")

    // Export model comparison metrics
    val metricsRows = Seq(
      ("Linear Regression", "Baseline linear model with cyclical time and lag features", lrRmse, lrMae, lrR2, lrMape, bestPredCol == "lr_pred", trainCount, testCount),
      ("Random Forest Regressor", "80-tree ensemble (maxDepth=8)", rfRmse, rfMae, rfR2, rfMape, bestPredCol == "rf_pred", trainCount, testCount),
      ("Gradient-Boosted Trees (GBT)", "60-iteration boosted trees (maxDepth=5)", gbtRmse, gbtMae, gbtR2, gbtMape, bestPredCol == "gbt_pred", trainCount, testCount)
    ).toDF("model_name", "description", "rmse", "mae", "r2", "mape_pct", "is_best", "train_hours", "test_hours")
    SparkUtils.writeJsonArray(metricsRows, outDir.resolve("model_metrics.json"))

    // Export seasonal split evaluation for best model
    val seasonalMetrics = Seq(
      ("January 2025 Test Week (Jan 25-31)", "2025-01", janBestRmse, janBestMae, janBestR2, janBestMape),
      ("July 2025 Test Week (Jul 25-31)", "2025-07", julBestRmse, julBestMae, julBestR2, julBestMape)
    ).toDF("segment", "month_tag", "rmse", "mae", "r2", "mape_pct")
    SparkUtils.writeJsonArray(seasonalMetrics, outDir.resolve("seasonal_evaluation.json"))

    // Export feature importances & LR coefficients
    val rfImp = rfModel.featureImportances.toArray
    val gbtImp = gbtModel.featureImportances.toArray
    val lrCoefs = lrModel.coefficients.toArray

    val featureLabels = Map(
      "hour_d" -> "Hour of Day (0-23)",
      "hour_sin" -> "Cyclical Hour (sin)",
      "hour_cos" -> "Cyclical Hour (cos)",
      "day_of_week_d" -> "Day of Week (1-7)",
      "is_weekend_d" -> "Weekend Indicator",
      "is_july" -> "Summer Season (July)",
      "lag_1h" -> "Previous Hour Demand (t-1h)",
      "lag_24h" -> "Same Hour Yesterday (t-24h)",
      "rolling_3h_avg" -> "Rolling 3-Hour Avg (t-1..t-3)"
    )

    val importanceRows = FeatureCols.indices.map { i =>
      val name = FeatureCols(i)
      (
        name,
        featureLabels.getOrElse(name, name),
        BigDecimal(rfImp(i) * 100.0).setScale(2, BigDecimal.RoundingMode.HALF_UP).toDouble,
        BigDecimal(gbtImp(i) * 100.0).setScale(2, BigDecimal.RoundingMode.HALF_UP).toDouble,
        BigDecimal(lrCoefs(i)).setScale(4, BigDecimal.RoundingMode.HALF_UP).toDouble
      )
    }.toDF("feature_key", "feature_label", "rf_importance_pct", "gbt_importance_pct", "lr_coefficient")
      .orderBy(desc("rf_importance_pct"))
    SparkUtils.writeJsonArray(importanceRows, outDir.resolve("feature_importance.json"))

    // Export actual vs predicted for all 336 test hours
    val actualVsPred = testPredictions
      .withColumn("month_tag", when(col("month_num") === 1, lit("2025-01")).otherwise(lit("2025-07")))
      .withColumn("best_pred", col(bestPredCol))
      .withColumn("error_sessions", round(col("label") - col(bestPredCol), 1))
      .select(
        col("date_str").alias("date"),
        col("month_tag"),
        col("hour_of_day").alias("hour"),
        col("day_name"),
        col("is_weekend"),
        col("label").cast("long").alias("actual_sessions"),
        col("total_elec_kwh").alias("actual_kwh"),
        col("lr_pred"),
        col("rf_pred"),
        col("gbt_pred"),
        col("best_pred"),
        col("error_sessions")
      )
      .orderBy("date", "hour")
    SparkUtils.writeJsonArray(actualVsPred, outDir.resolve("actual_vs_predicted.json"))

    // Export full-dataset slot baselines + LR parameters for interactive forecast endpoint
    val fullPred1 = lrModel.transform(mlData)
    val fullPred2 = rfModel.transform(fullPred1)
    val fullPredAll = gbtModel.transform(fullPred2)

    val slotBaselines = fullPredAll
      .groupBy("month_num", "is_weekend", "hour_of_day")
      .agg(
        round(avg("label"), 1).alias("avg_actual_sessions"),
        round(min("label"), 0).alias("min_actual_sessions"),
        round(max("label"), 0).alias("max_actual_sessions"),
        round(avg("avg_kwh_per_session"), 2).alias("avg_kwh_per_session"),
        round(avg("lag_1h"), 1).alias("typical_lag_1h"),
        round(avg("lag_24h"), 1).alias("typical_lag_24h"),
        round(avg("rolling_3h_avg"), 1).alias("typical_rolling_3h"),
        round(avg(greatest(lit(0.0), col("rf_pred"))), 1).alias("avg_rf_pred"),
        round(avg(greatest(lit(0.0), col("gbt_pred"))), 1).alias("avg_gbt_pred"),
        round(avg(greatest(lit(0.0), col("lr_pred"))), 1).alias("avg_lr_pred")
      )
      .orderBy("month_num", "is_weekend", "hour_of_day")
    SparkUtils.writeJsonArray(slotBaselines, outDir.resolve("slot_baselines.json"))

    // Save Linear Regression formula parameters & model metadata to models/
    val coefJson = FeatureCols.indices.map { i =>
      s""""${FeatureCols(i)}": ${lrCoefs(i)}"""
    }.mkString(", ")

    val bestModelName = bestPredCol match {
      case "rf_pred"  => "Random Forest Regressor"
      case "gbt_pred" => "Gradient-Boosted Trees (GBT)"
      case _          => "Linear Regression"
    }

    val modelMetaJson =
      s"""{
         |  "spark_version": "${spark.version}",
         |  "scala_version": "2.13.18",
         |  "dataset": "Beijing 2025 (orders_2025-01_public.parquet + orders_2025-07_public.parquet)",
         |  "train_hours": $trainCount,
         |  "test_hours": $testCount,
         |  "split_strategy": "Chronological within each month (Train: Days 2-24, Test: Days 25-31)",
         |  "best_model": "$bestModelName",
         |  "best_model_col": "$bestPredCol",
         |  "linear_regression": {
         |    "intercept": ${lrModel.intercept},
         |    "coefficients": { $coefJson }
         |  }
         |}
         |""".stripMargin

    SparkUtils.writeRawJson(modelMetaJson, modelsDir.resolve("model_metadata.json"))

    // Attempt native Spark MLlib model persistence (optional on Windows without winutils.exe)
    val savedModelResult = Try {
      val modelPath = modelsDir.resolve("spark_best_model").toAbsolutePath.toString
      bestPredCol match {
        case "rf_pred"  => rfModel.write.overwrite().save(modelPath)
        case "gbt_pred" => gbtModel.write.overwrite().save(modelPath)
        case _          => lrModel.write.overwrite().save(modelPath)
      }
    }
    savedModelResult.fold(
      ex => println(s"[EVision] Note: Native Hadoop Parquet model save skipped on Windows (${ex.getClass.getSimpleName}: ${ex.getMessage}); JSON metadata saved in models/model_metadata.json"),
      _ => println("[EVision] Native Spark MLlib model saved to models/spark_best_model")
    )

    mlData.unpersist()
    trainDF.unpersist()
    testDF.unpersist()
    testPredictions.unpersist()
    println("[EVision] DemandPredictionJob completed successfully.")
  }
}
