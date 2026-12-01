package com.evision

import org.apache.spark.sql.SparkSession
import java.nio.file.Paths

object BeijingInspect {
  def main(args: Array[String]): Unit = {

    val spark = SparkSession.builder()
      .appName("EVision Beijing Data Inspection")
      .master("local[*]")
      .config("spark.driver.host", "127.0.0.1")
      .config("spark.driver.bindAddress", "127.0.0.1")
      .getOrCreate()

    spark.sparkContext.setLogLevel("ERROR")

    val dataPath = Paths.get("..", "data", "processed", "beijing_2025")
      .toAbsolutePath.toString

    val january = spark.read.parquet(
      s"$dataPath/orders_2025-01_public.parquet"
    )

    val july = spark.read.parquet(
      s"$dataPath/orders_2025-07_public.parquet"
    )

    val stations = spark.read.parquet(
      s"$dataPath/stations_public.parquet"
    )

    println("\n===== JANUARY DATA =====")
    january.printSchema()
    january.show(5, false)
    println("January records: " + january.count())

    println("\n===== JULY DATA =====")
    july.printSchema()
    july.show(5, false)
    println("July records: " + july.count())

    println("\n===== STATION DATA =====")
    stations.printSchema()
    stations.show(5, false)
    println("Station records: " + stations.count())

    spark.stop()
  }
}
