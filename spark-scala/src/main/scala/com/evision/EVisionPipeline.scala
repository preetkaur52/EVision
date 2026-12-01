package com.evision

/**
 * Unified Spark + Scala entry point that executes all three EVision stages:
 *   1. Beijing 2025 Demand & Station Analytics (8.54M transactions)
 *   2. Beijing 2025 Hourly Demand MLlib Training & Evaluation
 *   3. India Charging Network Coverage & Location Recommendation (28.5k stations)
 */
object EVisionPipeline {
  def main(args: Array[String]): Unit = {
    val spark = SparkUtils.createSparkSession("EVision Full Pipeline")
    try {
      val t0 = System.currentTimeMillis()
      println("==========================================================")
      println("  EVision Spark 4.3.0 / Scala 2.13.18 Analytics Pipeline  ")
      println("==========================================================")

      BeijingAnalyticsJob.run(spark)
      DemandPredictionJob.run(spark)
      IndiaGeoAnalysisJob.run(spark)

      val elapsedSec = (System.currentTimeMillis() - t0) / 1000.0
      println("==========================================================")
      println(f"  All EVision Spark stages completed in $elapsedSec%.1f seconds.")
      println("==========================================================")
    } finally {
      spark.stop()
    }
  }
}
