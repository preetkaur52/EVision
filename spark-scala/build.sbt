
ThisBuild / version := "0.1.0"
ThisBuild / scalaVersion := "2.13.18"

lazy val root = (project in file("."))
  .settings(
    name := "EVision",
    libraryDependencies ++= Seq(
      "org.apache.spark" %% "spark-sql" % "4.3.0",
      "org.apache.spark" %% "spark-mllib" % "4.3.0"
    ),
    Compile / run / fork := true,
    Compile / run / javaOptions ++= Seq("-Xmx3g", "-Xms512m")
  )
